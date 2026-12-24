import { createHmac, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { resolveAuthenticatedBillingIdentity } from "@/lib/entitlements/identity";
import { createEntitlementStoreFromEnv } from "@/lib/entitlements/store";
import { createInstagramLookupCacheFromEnv } from "@/lib/instagram/lookup-cache";
import { fetchSandbaseTaggedPosts } from "@/lib/instagram/sandbase";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { TURNSTILE_TAGGED_VIEWER_ACTION } from "@/lib/security/turnstile-shared";
import type { TaggedResponse } from "@/lib/tagged/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type SuccessfulLookup = Extract<TaggedResponse, { ok: true }>;

function respond(result: TaggedResponse, status = 200) {
  return NextResponse.json(result, { status, headers: NO_STORE_HEADERS });
}

function error(code: string, message: string, status: number) {
  return respond({ ok: false, error: { code, message } }, status);
}

const unavailable = () => error("UNAVAILABLE", "The Tagged Viewer is temporarily unavailable.", 503);

export async function POST(request: Request) {
  const limit = Number(process.env.SANDBASE_TAGGED_DAILY_LIMIT ?? 0);
  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY?.trim();
  const secret = process.env.ENTITLEMENT_HASH_SECRET?.trim() || turnstileSecret;
  if (!Number.isInteger(limit) || limit < 2 || limit > 40 || !process.env.SANDBASE_API_KEY?.trim()
    || !turnstileSecret || !secret) return unavailable();

  if (Number(request.headers.get("content-length") ?? 0) > 4096) {
    return error("INVALID_REQUEST", "The lookup request is too large.", 413);
  }
  const input = await request.json().catch(() => null) as { username?: unknown; turnstileToken?: unknown } | null;
  const username = normalizeInstagramUsername(input?.username);
  if (!username) return error("INVALID_USERNAME", "Enter a valid Instagram username.", 400);

  const store = createEntitlementStoreFromEnv();
  const cache = createInstagramLookupCacheFromEnv<SuccessfulLookup>();
  if (!store || !cache) return unavailable();
  const lookupId = randomUUID();
  const ip = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const hash = (value: string) => createHmac("sha256", secret).update(value).digest("hex");
  const ipHash = hash(ip);

  try {
    const identity = await resolveAuthenticatedBillingIdentity();
    if (!identity) return error("AUTH_REQUIRED", "Sign in to ScanInsta for a free Tagged Viewer lookup.", 401);
    const proof = await verifyTurnstileToken(input?.turnstileToken, turnstileSecret, {
      expectedAction: TURNSTILE_TAGGED_VIEWER_ACTION, remoteIp: ip,
    });
    if (!proof.ok) return error(proof.error.code, proof.error.message, proof.status);
    if (!(await store.claimTurnstileToken(hash(String(input?.turnstileToken).trim())))) {
      return error("BOT_VERIFICATION_REQUIRED", "Complete a fresh verification and try again.", 403);
    }
    const allowance = await store.claimViewerFreeAttempt(identity.accountId, ipHash, "tagged", lookupId);
    if (!allowance.ok) return error("DAILY_LIMIT", "You have used your free Tagged Viewer lookup for this UTC day.", 429);

    let consumed = false;
    try {
      const key = `instagram-tagged:v1:${username}`;
      const existing = await cache.get(key);
      if (existing?.ok) {
        consumed = true;
        return respond(existing);
      }
      const lock = `${key}:lock`;
      if (!await cache.acquireLock(lock, lookupId, 35000)) {
        return error("IN_PROGRESS", "This profile is already being checked. Try again shortly.", 429);
      }
      try {
        const filled = await cache.get(key);
        const result = filled?.ok ? filled : await fetchSandbaseTaggedPosts(
          username, lookupId, () => store.claimSandbaseTaggedCall(limit, 100),
        );
        if (!result.ok) {
          const status = result.error.code === "PRIVATE" ? 403 : result.error.code === "ACCOUNT_UNAVAILABLE" ? 404 : 503;
          return respond(result, status);
        }
        if (!filled?.ok) await cache.set(key, result, 300).catch(() => undefined);
        consumed = true;
        return respond(result);
      } finally {
        await cache.releaseLock(lock, lookupId).catch(() => undefined);
      }
    } finally {
      if (!consumed) await store.releaseViewerFreeAttempt(allowance.reservation).catch(() => undefined);
    }
  } catch {
    console.warn("Tagged Viewer lookup unavailable", { lookupId });
    return unavailable();
  }
}
