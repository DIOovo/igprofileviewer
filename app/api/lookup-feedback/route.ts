import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { createDatabaseFromEnv } from "@/lib/db";
import { resolveAuthenticatedBillingIdentity } from "@/lib/entitlements/identity";
import { createEntitlementStoreFromEnv } from "@/lib/entitlements/store";
import { requestChatgptGrant } from "@/lib/experiments/chatgpt";
import { feedbackActor, feedbackSecret } from "@/lib/feedback/config";
import { featureProposalsEnabled } from "@/lib/feedback/proposals";
import { SURVEY_RATINGS, type SurveyRating } from "@/lib/feedback/types";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function reply(status: string, code: number) {
  return NextResponse.json({ status }, { status: code, headers: NO_STORE_HEADERS });
}

export async function POST(request: Request) {
  const secret = feedbackSecret();
  if (!secret) return reply("unavailable", 404);
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin) return reply("invalid", 403);
  if (Number(request.headers.get("content-length") ?? 0) > 6_000) return reply("invalid", 400);

  const raw = await request.text().catch(() => "");
  if (raw.length > 6_000) return reply("invalid", 400);
  let body;
  try { body = JSON.parse(raw); } catch { return reply("invalid", 400); }
  const { lookupId, rating, comment } = body ?? {};
  const featureRequest = typeof comment === "string" ? comment.trim() : "";
  if (
    typeof lookupId !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(lookupId)
    || !SURVEY_RATINGS.includes(rating)
    || (comment !== undefined && (typeof comment !== "string" || comment.length > 300))
    || (!featureRequest && !featureProposalsEnabled())
  ) return reply("invalid", 400);

  try {
    const db = createDatabaseFromEnv();
    const store = createEntitlementStoreFromEnv();
    if (!db || !store) return reply("unavailable", 503);
    const [lookup] = await db.query<{ account_id: string | null; anonymous_identity_hash: string | null; operation: string; outcome: string }>(
      `select account_id, anonymous_identity_hash, operation, outcome
       from public.usage_ledger where request_id = $1::uuid
       and created_at >= now() - interval '24 hours' and credits = 0
       and operation in ('profile_lookup', 'story_lookup', 'post_lookup', 'highlights_list_lookup', 'highlight_detail_lookup')
       and outcome in ('success', 'business_error', 'provider_error')`,
      [lookupId],
    );
    if (!lookup) return reply("ineligible", 403);

    let actor: string;
    let guestIpHash: string | undefined;
    if (lookup.account_id) {
      const account = await resolveAuthenticatedBillingIdentity();
      if (!account || account.accountId !== lookup.account_id) return reply("ineligible", 403);
      actor = feedbackActor("account", account.accountId, secret);
    } else {
      const visitor = await requestChatgptGrant(request);
      const ip = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
        || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
        || request.headers.get("x-real-ip") || "unknown";
      guestIpHash = createHmac("sha256", secret).update(ip).digest("hex");
      if (!visitor || guestIpHash !== lookup.anonymous_identity_hash) return reply("ineligible", 403);
      actor = feedbackActor("guest", visitor, secret);
    }

    const status = await store.grantLookupFeedback(actor, lookupId.toLowerCase(), {
      rating: rating as SurveyRating, comment: featureRequest,
      operation: lookup.operation, outcome: lookup.outcome,
      submittedAt: new Date().toISOString(),
    }, guestIpHash);
    return reply(status, status === "network_limit" ? 429 : 200);
  } catch {
    return reply("unavailable", 503);
  }
}
