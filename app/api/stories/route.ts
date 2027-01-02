import { PAID_VIEWER_CREDIT_COST } from "@/lib/entitlements/viewer-costs";
import { withLookupFeedback } from "@/lib/feedback/config";
import { requestChatgptGrant, CHATGPT_LIMIT_MESSAGE } from "@/lib/experiments/chatgpt";
import { reportChatgptQuery } from "@/lib/experiments/chatgpt-server";
import { createHmac, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { resolveBillingIdentity, resolveAuthenticatedBillingIdentity } from "@/lib/entitlements/identity";
import { paidCreditLimit } from "@/lib/entitlements/plans";
import { createEntitlementStoreFromEnv } from "@/lib/entitlements/store";
import type { BillingIdentity, Reservation, ViewerFreeAttemptReservation } from "@/lib/entitlements/types";
import {
  isPassReservationFailure,
  normalizePassOperationId,
  normalizePaymentMethod,
  normalizeViewerBillingMode,
  reservePayment,
} from "@/lib/entitlements/payment-method";
import { isFreeTierBlocked } from "@/lib/feature-flags/enforcement";
import { fetchSandbaseStories } from "@/lib/instagram/sandbase";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";
import { TURNSTILE_ANONYMOUS_STORY_ACTION } from "@/lib/security/turnstile-shared";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { createStoryCacheFromEnv } from "@/lib/stories/cache";
import { getStoriesWithCache } from "@/lib/stories/service";
import { fetchSocialCrawlStories } from "@/lib/stories/socialcrawl";
import type { StoryLookupErrorCode, StoryLookupResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 4_096;
const PAID_STORY_CREDITS = PAID_VIEWER_CREDIT_COST.story;
const FREE_VIEWER_PROVIDER_CALLS_PER_UTC_DAY = 100;
const PROVIDER_FAILURES = new Set<StoryLookupErrorCode>([
  "UPSTREAM_TIMEOUT",
  "PROVIDER_ERROR",
  "UPSTREAM_UNAVAILABLE",
  "INSUFFICIENT_CREDITS",
  "CONFIGURATION_ERROR",
  "RATE_LIMITED",
  "NETWORK_ERROR",
  "INTERNAL",
]);

const STATUS: Record<StoryLookupErrorCode, number> = {
  STORY_LOOKUP_DISABLED: 503,
  FREE_TIER_DISABLED: 403,
  INVALID_USERNAME: 400,
  ACCOUNT_NOT_FOUND: 404,
  PRIVATE_OR_UNAVAILABLE: 403,
  BOT_VERIFICATION_REQUIRED: 403,
  BOT_VERIFICATION_UNAVAILABLE: 503,
  FREE_STORY_DAILY_LIMIT_REACHED: 429,
  FREE_VIEWER_DAILY_LIMIT_REACHED: 429,
  FREE_VIEWER_BUDGET_REACHED: 503,
  MONTHLY_CREDIT_LIMIT_REACHED: 402,
  AUTH_REQUIRED: 401,
  ONE_TIME_PASS_REQUIRED: 402,
  PASS_OPERATION_CONFLICT: 409,
  INVALID_PAYMENT_METHOD: 400,
  UPSTREAM_TIMEOUT: 504,
  PROVIDER_ERROR: 502,
  UPSTREAM_UNAVAILABLE: 503,
  INSUFFICIENT_CREDITS: 503,
  CONFIGURATION_ERROR: 503,
  RATE_LIMITED: 429,
  NETWORK_ERROR: 502,
  INTERNAL: 500,
};

function error(code: StoryLookupErrorCode, message: string, pricingUrl?: string, actionUrl?: string): StoryLookupResponse {
  return { ok: false, error: { code, message, ...(pricingUrl ? { pricingUrl } : {}), ...(actionUrl ? { actionUrl } : {}) } };
}

function respond(payload: StoryLookupResponse, requestId?: string, status?: number) {
  return NextResponse.json(payload, {
    status: status ?? (payload.ok ? 200 : STATUS[payload.error.code]),
    headers: { ...NO_STORE_HEADERS, ...(requestId ? { "X-Request-Id": requestId } : {}) },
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

function quotaError(identity: BillingIdentity): StoryLookupResponse {
  if (identity.kind === "anonymous") {
    return error(
      "FREE_STORY_DAILY_LIMIT_REACHED",
      "You've used today's free Story lookup. See pricing for more capacity.",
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
    `You need ${PAID_STORY_CREDITS} credits for a Story lookup with active Stories. Your plan includes ${paidCreditLimit(identity.plan).toLocaleString("en-US")} monthly credits.`,
    "/pricing",
  );
}

export async function POST(request: Request) {
  if (process.env.STORY_LOOKUP_ENABLED !== "true") {
    return respond(error("STORY_LOOKUP_DISABLED", "Story lookup is temporarily unavailable."));
  }

  const requestId = randomUUID();
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return respond(error("INVALID_USERNAME", "Enter a valid Instagram username."), requestId);
  }

  const body = await request.json().catch(() => null) as {
    username?: unknown;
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
  const username = normalizeInstagramUsername(body?.username);
  if (!username) return respond(error("INVALID_USERNAME", "Enter a valid Instagram username."), requestId);

  const cache = createStoryCacheFromEnv();
  const store = createEntitlementStoreFromEnv();
  if (!cache || !store || !process.env.SOCIALCRAWL_API_KEY?.trim()
    || !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || !process.env.TURNSTILE_SECRET_KEY?.trim()) {
    return respond(error("CONFIGURATION_ERROR", "Story lookup is not configured."), requestId);
  }

  const ip = requestIp(request);
  const secret = process.env.ENTITLEMENT_HASH_SECRET?.trim() || process.env.TURNSTILE_SECRET_KEY;
  const identityHash = hash(ip, secret);
  const startedAt = Date.now();

  try {
    const verification = await verifyTurnstileToken(body?.turnstileToken, process.env.TURNSTILE_SECRET_KEY, {
      expectedAction: TURNSTILE_ANONYMOUS_STORY_ACTION,
      remoteIp: ip,
    });
    if (!verification.ok) return respond(verification as StoryLookupResponse, requestId, verification.status);

    const tokenHash = hash(String(body?.turnstileToken).trim(), secret);
    if (!(await store.claimTurnstileToken(tokenHash))) {
      return respond(error("BOT_VERIFICATION_REQUIRED", "Please complete a fresh verification and try again."), requestId);
    }
    if ((await store.incrementBaseRate(identityHash)) > 60) {
      return respond(error("RATE_LIMITED", "Too many requests."), requestId);
    }

    const targetHash = hash(username, secret);

    const promotion = billingMode === "free" ? await requestChatgptGrant(request) : null;
    if (billingMode === "free") {
      const identity = promotion ? { accountId: null, plan: "free" as const } : await resolveAuthenticatedBillingIdentity();
      if (!identity) {
        return respond(error("AUTH_REQUIRED", "Sign in to use the daily free Story Viewer lookup.", undefined, "/auth/sign-in?returnTo=/anonymous-story-viewer"), requestId);
      }

      const claimed = promotion
        ? await store.claimChatgptFreeAttempt!(promotion, identityHash, requestId)
        : await store.claimViewerFreeAttempt(identity.accountId!, identityHash, "story", requestId);
      if (!claimed.ok) {
        return respond(error(
          "FREE_VIEWER_DAILY_LIMIT_REACHED",
          promotion ? CHATGPT_LIMIT_MESSAGE : claimed.reason === "in_progress"
            ? "A free Story Viewer lookup is already in progress."
            : "Your daily free Story Viewer lookup has been used. Choose Credits to continue.",
          "/pricing",
        ), requestId);
      }
      const freeAttempt: ViewerFreeAttemptReservation = claimed.reservation;

      let providerCallPerformed = false;
      let lookup: Awaited<ReturnType<typeof getStoriesWithCache>>;
      try {
        lookup = await getStoriesWithCache(username, {
          cache,
          fetchStories: async () => {
            const sandbase = await fetchSandbaseStories(username, requestId, async (limit) => {
              const allowed = await store.claimSandbaseStoriesCall(limit, FREE_VIEWER_PROVIDER_CALLS_PER_UTC_DAY);
              if (allowed) providerCallPerformed = true;
              return allowed;
            });
            if (sandbase) return sandbase;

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
                } as StoryLookupResponse & { ok: false },
                providerCreditsUsed: 0,
                diagnostics: { dropped: 0, hasMore: false, total: null, pageSize: null },
              };
            }
            providerCallPerformed = true;
            return fetchSocialCrawlStories(username, requestId);
          },
        });
      } catch (cause) {
        if (promotion || freeAttempt.feedbackBonusKey) await store.releaseViewerFreeAttempt(freeAttempt).catch(() => undefined);
        console.error("Story lookup service error", { requestId, cause });
        await store.recordUsage({
          requestId,
          accountId: identity.accountId,
          anonymousIdentityHash: promotion ? identityHash : null,
          usernameHash: targetHash,
          credits: 0,
          operation: "story_lookup",
          cacheHit: false,
          plan: identity.plan,
          allocations: [],
          providerCallPerformed: false,
          providerCreditsUsed: 0,
          outcome: "provider_error",
        });
        return respond(error("INTERNAL", "We couldn't load the stories right now. Please try again."), requestId);
      }

      if (!lookup.response.ok && lookup.response.error.code === "FREE_VIEWER_BUDGET_REACHED") {
        await store.recordUsage({
          requestId,
          accountId: identity.accountId,
          anonymousIdentityHash: promotion ? identityHash : null,
          usernameHash: targetHash,
          credits: 0,
          operation: "story_lookup",
          cacheHit: false,
          plan: identity.plan,
          allocations: [],
          providerCallPerformed: false,
          providerCreditsUsed: 0,
          outcome: "limit_reached",
        });
        return respond(lookup.response, requestId);
      }

      await store.recordUsage({
        requestId,
        accountId: identity.accountId,
        anonymousIdentityHash: promotion ? identityHash : null,
        usernameHash: targetHash,
        credits: 0,
        operation: "story_lookup",
        cacheHit: lookup.cacheHit,
        plan: identity.plan,
        allocations: [],
        providerCallPerformed,
        providerCreditsUsed: providerCallPerformed ? lookup.providerCreditsUsed : 0,
        outcome: lookup.response.ok ? "success" : "business_error",
      });

      console.info("Story free lookup completed", {
        requestId,
        status: lookup.response.ok ? lookup.response.status : lookup.response.error.code,
        cacheHit: lookup.cacheHit,
        storyCount: lookup.response.ok ? lookup.response.stories.length : 0,
        latencyMs: Date.now() - startedAt,
      });
      if (promotion) await reportChatgptQuery(request, requestId, "story", lookup.response.ok ? "success" : "business_error");
      return withLookupFeedback(respond(lookup.response, requestId), requestId);
    }

    const identity = await resolveBillingIdentity(identityHash, paymentMethod!);
    if (paymentMethod === "pass" && identity.kind !== "account") {
      return respond(error("AUTH_REQUIRED", "Sign in before using a One-Time Pass.", "/pricing#one-time-pass"), requestId);
    }
    if (await isFreeTierBlocked(identity)) {
      return respond(error("FREE_TIER_DISABLED", "Free tier is currently disabled. Please try again later."), requestId);
    }
    const creditsToReserve = identity.kind === "account" ? PAID_STORY_CREDITS : 1;
    const reserved = await reservePayment({
      store,
      identity,
      paymentMethod: paymentMethod!,
      requestId,
      operationId: passOperationId,
      operation: "story_lookup",
      requestFingerprint: targetHash,
      credits: creditsToReserve,
      story: true,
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
        requestId,
        accountId: identity.kind === "account" ? identity.accountId : null,
        anonymousIdentityHash: identity.kind === "anonymous" ? identity.identityHash : null,
        usernameHash: targetHash,
        credits: 0,
        operation: "story_lookup",
        cacheHit: false,
        plan: identity.plan,
        allocations: [],
        providerCallPerformed: false,
        providerCreditsUsed: 0,
        outcome: "limit_reached",
      });
      return respond(quotaError(identity), requestId);
    }

    const reservation: Reservation = reserved.reservation;
    let providerCallPerformed = false;
    let lookup: Awaited<ReturnType<typeof getStoriesWithCache>>;
    try {
      lookup = await getStoriesWithCache(username, {
        cache,
        fetchStories: async () => {
          const sandbase = await fetchSandbaseStories(username, requestId, async (limit) => {
            const allowed = await store.claimSandbaseStoriesCall(limit);
            if (allowed) providerCallPerformed = true;
            return allowed;
          });
          if (sandbase) return sandbase;

          providerCallPerformed = true;
          return fetchSocialCrawlStories(username, requestId);
        },
      });
    } catch (cause) {
      await store.release(reservation);
      console.error("Story lookup service error", { requestId, cause });
      return respond(error("INTERNAL", "We couldn't load the stories right now. Please try again."), requestId);
    }

    const active = lookup.response.ok && lookup.response.status === "ACTIVE_STORIES";
    const empty = lookup.response.ok && lookup.response.status === "NO_ACTIVE_STORIES";
    const providerFailure = !lookup.response.ok && PROVIDER_FAILURES.has(lookup.response.error.code);
    const shouldCommit = paymentMethod === "pass"
      ? active
      : identity.kind === "account" ? active : active || empty;
    if (shouldCommit) await store.commit(reservation);
    else await store.release(reservation);

    const chargedCredits = paymentMethod === "pass"
      ? 0
      : identity.kind === "account"
      ? active ? PAID_STORY_CREDITS : 0
      : active || empty ? 1 : 0;
    await store.recordUsage({
      requestId,
      accountId: identity.kind === "account" ? identity.accountId : null,
      anonymousIdentityHash: identity.kind === "anonymous" ? identity.identityHash : null,
      usernameHash: targetHash,
      credits: chargedCredits,
      operation: "story_lookup",
      cacheHit: lookup.cacheHit,
      plan: identity.plan,
      allocations: reservation.allocations,
      providerCallPerformed,
      providerCreditsUsed: providerCallPerformed ? lookup.providerCreditsUsed : 0,
      outcome: lookup.response.ok ? "success" : providerFailure ? "provider_error" : "business_error",
    });

    console.info("Story lookup completed", {
      requestId,
      status: lookup.response.ok ? lookup.response.status : lookup.response.error.code,
      cacheHit: lookup.cacheHit,
      storyCount: lookup.response.ok ? lookup.response.stories.length : 0,
      dropped: lookup.diagnostics.dropped,
      hasMore: lookup.diagnostics.hasMore,
      latencyMs: Date.now() - startedAt,
    });
    return respond(lookup.response, requestId);
  } catch (cause) {
    console.error("Story API internal error", { requestId, cause });
    return respond(error("INTERNAL", "We couldn't load the stories right now. Please try again."), requestId);
  }
}
