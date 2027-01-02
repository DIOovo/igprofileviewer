import { PAID_VIEWER_CREDIT_COST } from "@/lib/entitlements/viewer-costs";
import { withLookupFeedback } from "@/lib/feedback/config";
import { createHmac, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createEntitlementStoreFromEnv } from "@/lib/entitlements/store";
import { resolveBillingIdentity, resolveAuthenticatedBillingIdentity } from "@/lib/entitlements/identity";
import { nextUpgradePlan, paidCreditLimit, PLAN_LIMITS } from "@/lib/entitlements/plans";
import type { BillingIdentity, Reservation, ViewerFreeAttemptReservation } from "@/lib/entitlements/types";
import {
  isPassReservationFailure,
  normalizePassOperationId,
  normalizePaymentMethod,
  normalizeViewerBillingMode,
  reservePayment,
} from "@/lib/entitlements/payment-method";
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
const FREE_VIEWER_PROVIDER_CALLS_PER_UTC_DAY = 100;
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
  FREE_VIEWER_DAILY_LIMIT_REACHED: 429,
  FREE_VIEWER_BUDGET_REACHED: 503,
  MONTHLY_CREDIT_LIMIT_REACHED: 402,
  AUTH_REQUIRED: 401,
  ONE_TIME_PASS_REQUIRED: 402,
  PASS_OPERATION_CONFLICT: 409,
  INVALID_PAYMENT_METHOD: 400,
  UPSTREAM_TIMEOUT: 504,
  UPSTREAM_ERROR: 502,
  UPSTREAM_UNAVAILABLE: 503,
  INSUFFICIENT_CREDITS: 503,
  CONFIGURATION_ERROR: 503,
  RATE_LIMITED: 429,
  NETWORK_ERROR: 502,
  INTERNAL: 500,
};

function error(code: PostLookupErrorCode, message: string, pricingUrl?: string, actionUrl?: string): PostLookupResponse {
  return { ok: false, error: { code, message, ...(pricingUrl ? { pricingUrl } : {}), ...(actionUrl ? { actionUrl } : {}) } };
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

  const body = await request.json().catch(() => null) as {
    input?: unknown;
    turnstileToken?: unknown;
    billingMode?: unknown;
    paymentMethod?: unknown;
    operationId?: unknown;
  } | null;
  const billingMode = normalizeViewerBillingMode(body?.billingMode);
  if (!billingMode) return respond(error("INVALID_PAYMENT_METHOD", "Choose free, credits, or a One-Time Pass."), requestId);
  const paymentMethod = billingMode === "free" ? "credits" : normalizePaymentMethod(body?.paymentMethod);
  if (billingMode !== "free" && !paymentMethod) return respond(error("INVALID_PAYMENT_METHOD", "Choose credits or a One-Time Pass."), requestId);
  const passOperationId = paymentMethod === "pass" ? normalizePassOperationId(body?.operationId) : null;
  if (paymentMethod === "pass" && !passOperationId) {
    return respond(error("INVALID_PAYMENT_METHOD", "This Pass request is invalid."), requestId);
  }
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

    const targetHash = hash(normalized.shortcode, secret);

    if (billingMode === "free") {
      const identity = await resolveAuthenticatedBillingIdentity();
      if (!identity) {
        return respond(error("AUTH_REQUIRED", "Sign in to use the daily free Post Viewer lookup.", undefined, "/auth/sign-in?returnTo=/post-viewer"), requestId);
      }

      const claimed = await store.claimViewerFreeAttempt(identity.accountId, identityHash, "post", requestId);
      if (!claimed.ok) {
        return respond(error(
          "FREE_VIEWER_DAILY_LIMIT_REACHED",
          claimed.reason === "in_progress"
            ? "A free Post Viewer lookup is already in progress."
            : "Your daily free Post Viewer lookup has been used. Choose Credits to continue.",
          "/pricing",
        ), requestId);
      }
      const freeAttempt: ViewerFreeAttemptReservation = claimed.reservation;

      let providerCalled = false;
      let lookup: Awaited<ReturnType<typeof getPostWithCache>>;
      try {
        lookup = await getPostWithCache(normalized.shortcode, {
          cache,
          fetchPost: async () => {
            if (!(await store.claimViewerFreeProviderCall(FREE_VIEWER_PROVIDER_CALLS_PER_UTC_DAY))) {
              await store.releaseViewerFreeAttempt(freeAttempt).catch(() => undefined);
              return {
                response: {
                  ok: false as const,
                  error: {
                    code: "FREE_VIEWER_BUDGET_REACHED" as const,
                    message: "Today's free viewer budget is fully used. Please try again tomorrow or choose Credits.",
                    pricingUrl: "/pricing",
                  },
                },
                providerCreditsUsed: 0,
              };
            }
            providerCalled = true;
            return fetchSocialCrawlPost(normalized.url, requestId);
          },
        });
      } catch (cause) {
        if (freeAttempt.feedbackBonusKey) await store.releaseViewerFreeAttempt(freeAttempt).catch(() => undefined);
        console.error("Post service threw", { requestId, cause });
        await store.recordUsage({
          requestId, accountId: identity.accountId, anonymousIdentityHash: null,
          usernameHash: targetHash, credits: 0, operation: "post_lookup",
          cacheHit: false, plan: identity.plan, allocations: [],
          providerCallPerformed: providerCalled, providerCreditsUsed: 0, outcome: "provider_error",
        });
        return respond(error("INTERNAL", "Post lookup failed."), requestId);
      }

      if (!lookup.response.ok && lookup.response.error.code === "FREE_VIEWER_BUDGET_REACHED") {
        await store.recordUsage({
          requestId, accountId: identity.accountId, anonymousIdentityHash: null,
          usernameHash: targetHash, credits: 0, operation: "post_lookup",
          cacheHit: false, plan: identity.plan, allocations: [],
          providerCallPerformed: false, providerCreditsUsed: 0, outcome: "limit_reached",
        });
        return respond(lookup.response, requestId);
      }

      await store.recordUsage({
        requestId, accountId: identity.accountId, anonymousIdentityHash: null,
        usernameHash: targetHash, credits: 0, operation: "post_lookup",
        cacheHit: lookup.cacheHit, plan: identity.plan, allocations: [],
        providerCallPerformed: providerCalled,
        providerCreditsUsed: lookup.providerCreditsUsed,
        outcome: lookup.response.ok ? "success" : "business_error",
      });
      return withLookupFeedback(respond(lookup.response, requestId), requestId);
    }

    const identity = await resolveBillingIdentity(identityHash, paymentMethod!);
    if (paymentMethod === "pass" && identity.kind !== "account") {
      return respond(error("AUTH_REQUIRED", "Sign in before using a One-Time Pass.", "/pricing#one-time-pass"), requestId);
    }
    if (await isFreeTierBlocked(identity)) {
      return respond(error("FREE_TIER_DISABLED", "Free tier is currently disabled. Please try again later."), requestId);
    }
    const reserved = await reservePayment({
      store,
      identity,
      paymentMethod: paymentMethod!,
      requestId,
      operationId: passOperationId,
      operation: "post_lookup",
      requestFingerprint: targetHash,
      credits: PAID_VIEWER_CREDIT_COST.post,
    });
    if (!reserved.ok) {
      if (isPassReservationFailure(reserved)) {
        const conflict = reserved.reason !== "no_pass";
        return respond(error(
          conflict ? "PASS_OPERATION_CONFLICT" : "ONE_TIME_PASS_REQUIRED",
          conflict
            ? "This Pass task is already in progress or completed."
            : "You don't have an available One-Time Pass.",
          "/pricing#one-time-pass",
        ), requestId);
      }
      await store.recordUsage({
        requestId, accountId: identity.kind === "account" ? identity.accountId : null,
        anonymousIdentityHash: identity.kind === "anonymous" ? identity.identityHash : null,
        usernameHash: targetHash, credits: 0, operation: "post_lookup",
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
    const shouldCommit = paymentMethod === "pass" ? lookup.response.ok : !providerFailure;
    if (shouldCommit) await store.commit(reservation);
    else await store.release(reservation);
    await store.recordUsage({
      requestId, accountId: identity.kind === "account" ? identity.accountId : null,
      anonymousIdentityHash: identity.kind === "anonymous" ? identity.identityHash : null,
      usernameHash: targetHash, credits: paymentMethod === "pass" || providerFailure ? 0 : PAID_VIEWER_CREDIT_COST.post,
      operation: "post_lookup", cacheHit: lookup.cacheHit, plan: identity.plan,
      allocations: reservation.allocations, providerCallPerformed: providerCalled,
      providerCreditsUsed: providerCalled ? lookup.providerCreditsUsed : 0,
      outcome: lookup.response.ok ? "success" : providerFailure ? "provider_error" : "business_error",
    });
    return respond(lookup.response, requestId);
  } catch (cause) {
    console.error("Post API internal error", { requestId, cause });
    return respond(error("INTERNAL", "Post lookup failed."), requestId);
  }
}
