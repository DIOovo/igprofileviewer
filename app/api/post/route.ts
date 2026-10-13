import { createHmac, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createEntitlementStoreFromEnv } from "@/lib/entitlements/store";
import { resolveBillingIdentity } from "@/lib/entitlements/identity";
import { nextUpgradePlan, paidCreditLimit, PLAN_LIMITS } from "@/lib/entitlements/plans";
import type { BillingIdentity, Reservation } from "@/lib/entitlements/types";
import { isFreeTierBlocked } from "@/lib/feature-flags/enforcement";
import { createPostCacheFromEnv } from "@/lib/post/cache";
import { getPostWithCache } from "@/lib/post/service";
import { fetchSocialCrawlPost } from "@/lib/post/socialcrawl";
import { normalizeInstagramPostUrl } from "@/lib/post/url";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { TURNSTILE_POST_VIEWER_ACTION } from "@/lib/security/turnstile-shared";
import type { PostLookupErrorCode, PostLookupResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 4_096;
const PROVIDER_FAILURES = new Set<PostLookupErrorCode>([
  "UPSTREAM_TIMEOUT", "UPSTREAM_ERROR", "UPSTREAM_UNAVAILABLE", "NETWORK_ERROR",
  "INSUFFICIENT_CREDITS", "CONFIGURATION_ERROR", "INTERNAL",
]);
const STATUS: Record<PostLookupErrorCode, number> = {
  INVALID_POST_URL: 400,
  PRIVATE_OR_UNAVAILABLE: 403,
  DELETED: 404,
  NOT_FOUND: 404,
  FREE_TIER_DISABLED: 403,
  BOT_VERIFICATION_REQUIRED: 403,
  BOT_VERIFICATION_UNAVAILABLE: 503,
  FREE_DAILY_LIMIT_REACHED: 429,
  MONTHLY_CREDIT_LIMIT_REACHED: 402,
  UPSTREAM_TIMEOUT: 504,
  UPSTREAM_ERROR: 502,
  UPSTREAM_UNAVAILABLE: 503,
  INSUFFICIENT_CREDITS: 503,
  CONFIGURATION_ERROR: 503,
  RATE_LIMITED: 429,
  NETWORK_ERROR: 502,
  INTERNAL: 500,
};

function error(code: PostLookupErrorCode, message: string, pricingUrl?: string): PostLookupResponse {
  return { ok: false, error: { code, message, ...(pricingUrl ? { pricingUrl } : {}) } };
}

function respond(payload: PostLookupResponse, requestId: string, status?: number) {
  return NextResponse.json(payload, {
    status: status ?? (payload.ok ? 200 : STATUS[payload.error.code]),
    headers: { ...NO_STORE_HEADERS, "X-Request-Id": requestId },
  });
}

function requestIp(request: Request) {
  return request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip") || "unknown";
}

function hash(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest("hex");
}

function quotaError(identity: BillingIdentity): PostLookupResponse {
  if (identity.kind === "anonymous") {
    return error(
      "FREE_DAILY_LIMIT_REACHED",
      `You've used today's ${PLAN_LIMITS.free.dailyLookups} free lookups. See pricing for more capacity.`,
      "/pricing",
    );
  }
  if (identity.plan === "free") {
    return error(
      "MONTHLY_CREDIT_LIMIT_REACHED",
      "You've used all your credits. See pricing for more.",
      "/pricing",
    );
  }
  return error(
    "MONTHLY_CREDIT_LIMIT_REACHED",
    `You've used ${paidCreditLimit(identity.plan).toLocaleString("en-US")} lookups this month.`,
    "/pricing",
  );
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return respond(error("INVALID_POST_URL", "Enter a valid Instagram post or Reel URL."), requestId);
  }

  const body = await request.json().catch(() => null) as { input?: unknown; turnstileToken?: unknown } | null;
  const normalized = normalizeInstagramPostUrl(body?.input);
  if (!normalized) return respond(error("INVALID_POST_URL", "Enter a valid Instagram post or Reel URL."), requestId);

  const cache = createPostCacheFromEnv();
  const store = createEntitlementStoreFromEnv();
  if (!cache || !store || !process.env.SOCIALCRAWL_API_KEY?.trim()
    || !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || !process.env.TURNSTILE_SECRET_KEY?.trim()) {
    return respond(error("CONFIGURATION_ERROR", "Post lookup is not configured."), requestId);
  }

  const ip = requestIp(request);
  const secret = process.env.ENTITLEMENT_HASH_SECRET?.trim() || process.env.TURNSTILE_SECRET_KEY;
  const identityHash = hash(ip, secret);
  try {
    const verification = await verifyTurnstileToken(body?.turnstileToken, process.env.TURNSTILE_SECRET_KEY, {
      expectedAction: TURNSTILE_POST_VIEWER_ACTION,
      remoteIp: ip,
    });
    if (!verification.ok) return respond(verification as PostLookupResponse, requestId, verification.status);

    const tokenHash = hash(String(body?.turnstileToken).trim(), secret);
    if (!(await store.claimTurnstileToken(tokenHash))) {
      return respond(error("BOT_VERIFICATION_REQUIRED", "Please complete the verification and try again."), requestId);
    }
    if ((await store.incrementBaseRate(identityHash)) > 60) {
      return respond(error("RATE_LIMITED", "Too many requests."), requestId);
    }

    const identity = await resolveBillingIdentity(identityHash);
    if (await isFreeTierBlocked(identity)) {
      return respond(error("FREE_TIER_DISABLED", "Free tier is currently disabled. Please try again later."), requestId);
    }
    const reserved = await store.reserve(identity, requestId, 1);
    if (!reserved.ok) {
      await store.recordUsage({
        requestId, accountId: identity.kind === "account" ? identity.accountId : null,
        anonymousIdentityHash: identity.kind === "anonymous" ? identity.identityHash : null,
        usernameHash: hash(normalized.shortcode, secret), credits: 0, operation: "post_lookup",
        cacheHit: false, plan: identity.plan, allocations: [], providerCallPerformed: false,
        providerCreditsUsed: 0, outcome: "limit_reached",
      });
      return respond(quotaError(identity), requestId);
    }

    const reservation: Reservation = reserved.reservation;
    let providerCalled = false;
    let lookup: Awaited<ReturnType<typeof getPostWithCache>>;
    try {
      lookup = await getPostWithCache(normalized.shortcode, {
        cache,
        fetchPost: () => {
          providerCalled = true;
          return fetchSocialCrawlPost(normalized.url, requestId);
        },
      });
    } catch (cause) {
      await store.release(reservation);
      console.error("Post service threw", { requestId, cause });
      return respond(error("INTERNAL", "Post lookup failed."), requestId);
    }

    const providerFailure = !lookup.response.ok && PROVIDER_FAILURES.has(lookup.response.error.code);
    if (providerFailure) await store.release(reservation);
    else await store.commit(reservation);
    await store.recordUsage({
      requestId, accountId: identity.kind === "account" ? identity.accountId : null,
      anonymousIdentityHash: identity.kind === "anonymous" ? identity.identityHash : null,
      usernameHash: hash(normalized.shortcode, secret), credits: providerFailure ? 0 : 1,
      operation: "post_lookup", cacheHit: lookup.cacheHit, plan: identity.plan,
      allocations: reservation.allocations, providerCallPerformed: providerCalled,
      providerCreditsUsed: providerCalled ? null : 0,
      outcome: lookup.response.ok ? "success" : providerFailure ? "provider_error" : "business_error",
    });
    return respond(lookup.response, requestId);
  } catch (cause) {
    console.error("Post API internal error", { requestId, cause });
    return respond(error("INTERNAL", "Post lookup failed."), requestId);
  }
}
