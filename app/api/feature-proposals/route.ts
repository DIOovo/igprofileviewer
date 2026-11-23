import { NextResponse } from "next/server";
import { getNeonAuth } from "@/lib/auth/server";
import { createDatabaseFromEnv } from "@/lib/db";
import { ensureAppUser } from "@/lib/db/entitlements";
import { featureProposalsEnabled, submitFeatureProposal } from "@/lib/feedback/proposals";
import { FEATURE_PROPOSAL_FIELDS, proposalFieldHasDetail } from "@/lib/feedback/types";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";

export const runtime = "nodejs";

function reply(status: string, code: number) {
  return NextResponse.json({ status }, { status: code, headers: NO_STORE_HEADERS });
}

function textField(value: unknown, limit: number) {
  if (typeof value !== "string" || value.includes("\0")) return null;
  const trimmed = value.trim();
  return proposalFieldHasDetail(trimmed) && trimmed.length <= limit ? trimmed : null;
}

export async function POST(request: Request) {
  if (!featureProposalsEnabled()) return reply("unavailable", 404);
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply("invalid", 403);
  if (Number(request.headers.get("content-length") ?? 0) > 8_000) return reply("invalid", 400);
  const raw = await request.text().catch(() => "");
  if (raw.length > 8_000) return reply("invalid", 400);
  let body;
  try { body = JSON.parse(raw); } catch { return reply("invalid", 400); }
  const goal = textField(body?.goal, FEATURE_PROPOSAL_FIELDS.goal);
  const blocker = textField(body?.blocker, FEATURE_PROPOSAL_FIELDS.blocker);
  if (!goal || !blocker) return reply("invalid", 400);

  try {
    const session = await getNeonAuth()?.getSession();
    const user = session?.data?.user;
    if (session?.error || !user?.id || !user.emailVerified) return reply("sign_in", 401);
    const db = createDatabaseFromEnv();
    if (!db) return reply("unavailable", 503);
    const accountId = await ensureAppUser(db, { providerUserId: user.id, email: user.email });
    return reply(await submitFeatureProposal(db, accountId, goal, blocker), 200);
  } catch {
    return reply("unavailable", 503);
  }
}
