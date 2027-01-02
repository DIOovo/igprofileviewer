import { PAID_VIEWER_CREDIT_COST } from "@/lib/entitlements/viewer-costs";
import { withLookupFeedback } from "@/lib/feedback/config";
import { requestChatgptGrant, CHATGPT_LIMIT_MESSAGE } from "@/lib/experiments/chatgpt";
import { CHROME_PROFILE_DAILY_LIMIT, CHROME_PROFILE_PROVIDER_DAILY_LIMIT, getChromeProfileOffer } from "@/lib/experiments/chrome-profile";
import { reportChatgptQuery, reportChromeProfileQuery } from "@/lib/experiments/chatgpt-server";
import { createHmac, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { ProfileError, ProfileErrorCode, ProfileResponse } from "@/lib/types";
import { getMockProfile } from "@/lib/mock";
import { createProfileCacheFromEnv } from "@/lib/profile/cache";
import { fetchSandbaseProfile } from "@/lib/instagram/sandbase";
import { getProfileWithCache, readCachedProfilePreview } from "@/lib/profile/service";
import { fetchTikHubProfileAbout } from "@/lib/profile/tikhub";
import { fetchSocialCrawlProfile } from "@/lib/profile/socialcrawl";
import { normalizeInstagramUsername } from "@/lib/profile/username";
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
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { TURNSTILE_PROFILE_VIEWER_ACTION } from "@/lib/security/turnstile-shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 4_096;
const FREE_VIEWER_PROVIDER_CALLS_PER_UTC_DAY = 100;
const PROVIDER_FAILURE_CODES = new Set<ProfileErrorCode>([
  "UPSTREAM_TIMEOUT", "UPSTREAM_ERROR", "UPSTREAM_UNAVAILABLE",
  "NETWORK", "NETWORK_ERROR", "INTERNAL", "INSUFFICIENT_CREDITS",
]);

const STATUS_BY_CODE: Record<ProfileErrorCode, number> = {
  PROFILE_LOOKUP_DISABLED: 503,
  FREE_TIER_DISABLED: 403,
  INVALID_USERNAME: 400,
  NOT_FOUND: 404,
  PRIVATE: 403,
  BOT_VERIFICATION_REQUIRED: 403,
  BOT_VERIFICATION_UNAVAILABLE: 503,
  FREE_DAILY_LIMIT_REACHED: 429,
  FREE_VIEWER_DAILY_LIMIT_REACHED: 429,
  FREE_VIEWER_LOOKUP_IN_PROGRESS: 409,
  FREE_VIEWER_BUDGET_REACHED: 503,
  MONTHLY_CREDIT_LIMIT_REACHED: 402,
  AUTH_REQUIRED: 401,
  ONE_TIME_PASS_REQUIRED: 402,
  PASS_OPERATION_CONFLICT: 409,
  INVALID_PAYMENT_METHOD: 400,
  RATE_LIMITED: 429,
  UPSTREAM_ERROR: 502,
  UPSTREAM_UNAVAILABLE: 503,
  UPSTREAM_TIMEOUT: 504,
  INSUFFICIENT_CREDITS: 503,
  CONFIGURATION_ERROR: 503,
  NETWORK: 502,
  NETWORK_ERROR: 502,
  INTERNAL: 500,
};

function respond(payload: ProfileResponse, requestId: string, statusOverride?: number) {
  return NextResponse.json(payload, {
    status: statusOverride ?? (payload.ok ? 200 : STATUS_BY_CODE[payload.error.code]),
    headers: { ...NO_STORE_HEADERS, "X-Request-Id": requestId },
  });
}

function requestIp(request: Request): string {
  return request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip") || "unknown";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function error(code: ProfileErrorCode, message: string, details?: Omit<ProfileError, "code" | "message">): ProfileResponse {
  return { ok: false, error: { code, message, ...details } };
}

function nextFreeReset(): string {
  const reset = new Date();
  reset.setUTCHours(24, 0, 0, 0);
  return reset.toISOString();
}

function hashValue(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

function quotaError(identity: BillingIdentity): ProfileResponse {
  if (identity.kind === "anonymous") {
    return error(
      "FREE_DAILY_LIMIT_REACHED",
      "Sign in for the daily free Profile Viewer lookup or use Credits for additional lookups.",
      { pricingUrl: "/pricing", freeResetsAt: nextFreeReset() },
    );
  }
  if (identity.plan === "free") {
    return error(
      "MONTHLY_CREDIT_LIMIT_REACHED",
      "You've used all your credits. See pricing for more.",
      { upgradeUrl: "/pricing", extraCreditsAvailable: true },
    );
  }
  const limit = paidCreditLimit(identity.plan);
  return error(
    "MONTHLY_CREDIT_LIMIT_REACHED",
    `You've used ${limit.toLocaleString("en-US")} lookups this month.`,
    {
      upgradeUrl: "/pricing",
      upgradePlan: nextUpgradePlan(identity.plan),
      extraCreditsAvailable: true,
    },
  );
}

export async function POST(request: Request) {
  if (process.env.PROFILE_LOOKUP_ENABLED !== "true") {
    return NextResponse.json(
      error("PROFILE_LOOKUP_DISABLED", "Profile lookup is temporarily unavailable."),
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const requestId = randomUUID();
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return respond(error("INVALID_USERNAME", "Enter a valid username."), requestId);
  }

  const body = await request.json().catch(() => null);
  const input = isRecord(body) ? body.input : undefined;
  const turnstileToken = isRecord(body) ? body.turnstileToken : undefined;
  const billingMode = normalizeViewerBillingMode(isRecord(body) ? body.billingMode : undefined);
  const cacheOnly = isRecord(body) ? body.cacheOnly : undefined;
  if (!billingMode) {
    return respond(error("INVALID_PAYMENT_METHOD", "Choose free, credits, or a One-Time Pass."), requestId);
  }
  if (cacheOnly !== undefined && (cacheOnly !== true || billingMode !== "free")) {
    return respond(error("INVALID_PAYMENT_METHOD", "Choose the free preview to use the cache only."), requestId);
  }
  const paymentMethod = billingMode === "free" ? "credits" : normalizePaymentMethod(isRecord(body) ? body.paymentMethod : undefined);
  if (billingMode !== "free" && !paymentMethod) {
    return respond(error("INVALID_PAYMENT_METHOD", "Choose credits or a One-Time Pass."), requestId);
  }
  const passOperationId = paymentMethod === "pass"
    ? normalizePassOperationId(isRecord(body) ? body.operationId : undefined)
    : null;
  if (paymentMethod === "pass" && !passOperationId) {
    return respond(error("INVALID_PAYMENT_METHOD", "This Pass request is invalid."), requestId);
  }
  const username = normalizeInstagramUsername(input);
  if (!username) return respond(error("INVALID_USERNAME", "Enter a valid username."), requestId);

  const profileCache = createProfileCacheFromEnv();
  const entitlementStore = createEntitlementStoreFromEnv();
  const mockEnabled = process.env.NODE_ENV !== "production" && process.env.ENABLE_MOCK === "1";
  if (
    !profileCache || !entitlementStore
    || (!cacheOnly && !mockEnabled && !process.env.SOCIALCRAWL_API_KEY?.trim())
    || !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
    || !process.env.TURNSTILE_SECRET_KEY?.trim()
  ) {
    console.error("Profile API configuration error", { requestId });
    return respond(error("CONFIGURATION_ERROR", "Profile lookup is not configured."), requestId);
  }

  const ip = requestIp(request);
  const hashSecret = process.env.ENTITLEMENT_HASH_SECRET?.trim() || process.env.TURNSTILE_SECRET_KEY!;
  const anonymousIdentityHash = hashValue(ip, hashSecret);

  try {
    const verification = await verifyTurnstileToken(
      turnstileToken,
      process.env.TURNSTILE_SECRET_KEY,
      { expectedAction: TURNSTILE_PROFILE_VIEWER_ACTION, remoteIp: ip },
    );
    if (!verification.ok) return respond(verification, requestId, verification.status);

    const tokenHash = hashValue(String(turnstileToken).trim(), hashSecret);
    if (!(await entitlementStore.claimTurnstileToken(tokenHash))) {
      return respond(error("BOT_VERIFICATION_REQUIRED", "Please complete the verification and try again."), requestId);
    }

    if ((await entitlementStore.incrementBaseRate(anonymousIdentityHash)) > 60) {
      return respond(error("RATE_LIMITED", "Too many requests."), requestId);
    }

    const usernameHash = hashValue(username, hashSecret);

    if (cacheOnly) {
      const preview = await readCachedProfilePreview(username, profileCache);
      if (!preview) {
        return respond(error("AUTH_REQUIRED", "No cached preview is available. Sign in to look up this profile.", {
          actionUrl: "/auth/sign-in?returnTo=/",
        }), requestId);
      }
      await entitlementStore.recordUsage({
        requestId,
        accountId: null,
        anonymousIdentityHash,
        usernameHash,
        credits: 0,
        operation: "profile_lookup",
        cacheHit: preview.cacheHit,
        plan: "free",
        allocations: [],
        providerCallPerformed: false,
        providerCreditsUsed: preview.providerCreditsUsed,
        outcome: "success",
      });
      return respond(preview.response, requestId);
    }

    const promotion = billingMode === "free" ? await requestChatgptGrant(request) : null;
    if (billingMode === "free") {
      const account = promotion ? null : await resolveAuthenticatedBillingIdentity();
      const chrome = !promotion && !account ? getChromeProfileOffer(request) : null;
      const guest = Boolean(promotion || chrome);
      const identity = guest ? { accountId: null, plan: "free" as const } : account;
      if (!identity) {
        return respond(error("AUTH_REQUIRED", "Sign in to use the daily free Profile Viewer lookup.", {
          actionUrl: "/auth/sign-in?returnTo=/",
        }), requestId);
      }

      const claimed = promotion
        ? await entitlementStore.claimChatgptFreeAttempt!(promotion, anonymousIdentityHash, requestId)
        : chrome
          ? await entitlementStore.claimChatgptFreeAttempt!(chrome.visitorKey, chrome.ipHash, requestId, CHROME_PROFILE_DAILY_LIMIT)
          : await entitlementStore.claimViewerFreeAttempt(identity.accountId!, anonymousIdentityHash, "profile", requestId);
      if (!claimed.ok) {
        if (claimed.reason === "in_progress") {
          return respond(error("FREE_VIEWER_LOOKUP_IN_PROGRESS", "A free Profile Viewer lookup is already in progress."), requestId);
        }
        return respond(error(
          "FREE_VIEWER_DAILY_LIMIT_REACHED",
          chrome ? "This network's free guest lookup has been used today. Sign in to continue."
            : promotion ? CHATGPT_LIMIT_MESSAGE : "Your daily free Profile Viewer lookup has been used. Choose Credits to continue.",
          { pricingUrl: "/pricing", freeResetsAt: nextFreeReset() },
        ), requestId);
      }
      const freeAttempt: ViewerFreeAttemptReservation = claimed.reservation;

      let cacheHit = false;
      let providerCallCount = 0;
      const claimProviderCall = async (): Promise<boolean> => {
        const allowed = chrome
          ? await entitlementStore.claimViewerFreeProviderCall(FREE_VIEWER_PROVIDER_CALLS_PER_UTC_DAY, CHROME_PROFILE_PROVIDER_DAILY_LIMIT)
          : await entitlementStore.claimViewerFreeProviderCall(FREE_VIEWER_PROVIDER_CALLS_PER_UTC_DAY);
        if (!allowed) {
          await entitlementStore.releaseViewerFreeAttempt(freeAttempt).catch(() => undefined);
          return false;
        }
        providerCallCount++;
        return true;
      };

      let lookup: Awaited<ReturnType<typeof getProfileWithCache>>;
      try {
        lookup = await getProfileWithCache(username, {
          cache: profileCache,
          fetchProfile: async (handle, generation, cachedAbout) => {
            if (mockEnabled) {
              providerCallCount++;
              return { response: getMockProfile(handle), providerCreditsUsed: 0 };
            }
            const sandbase = await fetchSandbaseProfile(handle, generation, async (dailyLimit) => {
              const allowed = await entitlementStore.claimSandbaseProfileCall(
                dailyLimit,
                FREE_VIEWER_PROVIDER_CALLS_PER_UTC_DAY,
                chrome ? CHROME_PROFILE_PROVIDER_DAILY_LIMIT : undefined,
              );
              if (allowed) providerCallCount++;
              return allowed;
            });
            if (sandbase) return sandbase;

            return fetchSocialCrawlProfile(handle, generation, {
              fetchPreferredAbout: () => fetchTikHubProfileAbout(handle, generation, async (dailyLimit) => {
                const allowed = await entitlementStore.claimTikHubProfileAboutCall(
                  dailyLimit,
                  FREE_VIEWER_PROVIDER_CALLS_PER_UTC_DAY,
                  chrome ? CHROME_PROFILE_PROVIDER_DAILY_LIMIT : undefined,
                );
                if (allowed) providerCallCount++;
                return allowed;
              }),
            }, cachedAbout, claimProviderCall);
          },
          onCacheEvent: (cacheEvent) => {
            if (["hit", "in_flight", "hit_after_lock", "about_hit"].includes(cacheEvent)) cacheHit = true;
            console.info("Profile cache event", { requestId, cacheEvent });
          },
        });
      } catch (cause) {
        if (guest || freeAttempt.feedbackBonusKey) await entitlementStore.releaseViewerFreeAttempt(freeAttempt).catch(() => undefined);
        console.error("Profile service threw", { requestId, cause });
        await entitlementStore.recordUsage({
          requestId,
          accountId: identity.accountId,
          anonymousIdentityHash: guest ? anonymousIdentityHash : null,
          usernameHash,
          credits: 0,
          operation: "profile_lookup",
          cacheHit,
          plan: identity.plan,
          allocations: [],
          providerCallPerformed: providerCallCount > 0,
          providerCreditsUsed: 0,
          outcome: "provider_error",
        });
        if (chrome) await reportChromeProfileQuery(request, requestId, "provider_error", providerCallCount > 0 ? null : 0);
        return respond(error("INTERNAL", "Profile lookup failed."), requestId);
      } finally {
        if (freeAttempt.pendingKeys) {
          await entitlementStore.finishViewerFreeAttempt(freeAttempt).catch(() => undefined);
        }
      }

      const result = lookup.response;
      if (!result.ok && result.error.code === "FREE_VIEWER_BUDGET_REACHED") {
        await entitlementStore.recordUsage({
          requestId,
          accountId: identity.accountId,
          anonymousIdentityHash: guest ? anonymousIdentityHash : null,
          usernameHash,
          credits: 0,
          operation: "profile_lookup",
          cacheHit: false,
          plan: identity.plan,
          allocations: [],
          providerCallPerformed: providerCallCount > 0,
          providerCreditsUsed: lookup.providerCreditsUsed ?? 0,
          outcome: "limit_reached",
        });
        if (chrome) await reportChromeProfileQuery(request, requestId, "limit_reached", lookup.providerCreditsUsed);
        return respond({ ...result, error: { ...result.error, freeResetsAt: nextFreeReset() } }, requestId);
      }

      if (chrome && !result.ok) await entitlementStore.releaseViewerFreeAttempt(freeAttempt).catch(() => undefined);
      await entitlementStore.recordUsage({
        requestId,
        accountId: identity.accountId,
        anonymousIdentityHash: guest ? anonymousIdentityHash : null,
        usernameHash,
        credits: 0,
        operation: "profile_lookup",
        cacheHit: lookup.cacheHit,
        plan: identity.plan,
        allocations: [],
        providerCallPerformed: providerCallCount > 0,
        providerCreditsUsed: lookup.providerCreditsUsed,
        outcome: result.ok ? "success" : "business_error",
      });
      if (promotion) await reportChatgptQuery(request, requestId, "profile", result.ok ? "success" : "business_error");
      if (chrome) {
        await reportChromeProfileQuery(request, requestId, result.ok ? "success" : "business_error", lookup.providerCreditsUsed);
        return respond(result, requestId);
      }
      return withLookupFeedback(respond(result, requestId), requestId);
    }

    const identity = await resolveBillingIdentity(anonymousIdentityHash, paymentMethod!);
    if (paymentMethod === "pass" && identity.kind !== "account") {
      return respond(error("AUTH_REQUIRED", "Sign in before using a One-Time Pass.", { pricingUrl: "/pricing#one-time-pass" }), requestId);
    }
    if (await isFreeTierBlocked(identity)) {
      return respond(error("FREE_TIER_DISABLED", "Free tier is currently disabled. Please try again later."), requestId);
    }
    const reserved = await reservePayment({
      store: entitlementStore,
      identity,
      paymentMethod: paymentMethod!,
      requestId,
      operationId: passOperationId,
      operation: "profile_lookup",
      requestFingerprint: usernameHash,
      credits: PAID_VIEWER_CREDIT_COST.profile,
    });
    if (!reserved.ok) {
      if (isPassReservationFailure(reserved)) {
        const conflict = reserved.reason !== "no_pass";
        return respond(error(
          conflict ? "PASS_OPERATION_CONFLICT" : "ONE_TIME_PASS_REQUIRED",
          conflict
            ? "This Pass task is already in progress or completed."
            : "You don't have an available One-Time Pass.",
          { pricingUrl: "/pricing#one-time-pass" },
        ), requestId);
      }
      await entitlementStore.recordUsage({
        requestId,
        accountId: identity.kind === "account" ? identity.accountId : null,
        anonymousIdentityHash: identity.kind === "anonymous" ? identity.identityHash : null,
        usernameHash,
        credits: 0,
        operation: "profile_lookup",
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

    let cacheHit = false;
    let providerCallPerformed = false;
    let lookup: Awaited<ReturnType<typeof getProfileWithCache>>;
    try {
      lookup = await getProfileWithCache(username, {
        cache: profileCache,
        fetchProfile: async (handle, generation, cachedAbout) => {
          if (mockEnabled) {
            providerCallPerformed = true;
            return { response: getMockProfile(handle), providerCreditsUsed: 0 };
          }
          const sandbase = await fetchSandbaseProfile(handle, generation, async (dailyLimit) => {
            const allowed = await entitlementStore.claimSandbaseProfileCall(dailyLimit);
            if (allowed) providerCallPerformed = true;
            return allowed;
          });
          if (sandbase) return sandbase;

          providerCallPerformed = true;
          return fetchSocialCrawlProfile(handle, generation, {
            fetchPreferredAbout: () => fetchTikHubProfileAbout(
              handle,
              generation,
              (dailyLimit) => entitlementStore.claimTikHubProfileAboutCall(dailyLimit),
            ),
          }, cachedAbout);
        },
        onCacheEvent: (cacheEvent) => {
          if (["hit", "in_flight", "hit_after_lock", "about_hit"].includes(cacheEvent)) cacheHit = true;
          console.info("Profile cache event", { requestId, cacheEvent });
        },
      });
    } catch (cause) {
      await entitlementStore.release(reservation);
      await entitlementStore.recordUsage({
        requestId,
        accountId: identity.kind === "account" ? identity.accountId : null,
        anonymousIdentityHash: identity.kind === "anonymous" ? identity.identityHash : null,
        usernameHash: hashValue(username, hashSecret),
        credits: 0,
        operation: "profile_lookup",
        cacheHit,
        plan: identity.plan,
        allocations: reservation.allocations,
        providerCallPerformed,
        providerCreditsUsed: providerCallPerformed ? null : 0,
        outcome: "provider_error",
      });
      console.error("Profile service threw", { requestId, cause });
      return respond(error("INTERNAL", "Profile lookup failed."), requestId);
    }

    const result = lookup.response;
    const providerFailure = !result.ok && PROVIDER_FAILURE_CODES.has(result.error.code);
    const shouldCommit = paymentMethod === "pass" ? result.ok : !providerFailure;
    if (shouldCommit) await entitlementStore.commit(reservation);
    else await entitlementStore.release(reservation);

    await entitlementStore.recordUsage({
      requestId,
      accountId: identity.kind === "account" ? identity.accountId : null,
      anonymousIdentityHash: identity.kind === "anonymous" ? identity.identityHash : null,
      usernameHash,
      credits: paymentMethod === "pass" || providerFailure ? 0 : PAID_VIEWER_CREDIT_COST.profile,
      operation: "profile_lookup",
      cacheHit: lookup.cacheHit,
      plan: identity.plan,
      allocations: reservation.allocations,
      providerCallPerformed,
      providerCreditsUsed: providerCallPerformed ? lookup.providerCreditsUsed : 0,
      outcome: result.ok ? "success" : providerFailure ? "provider_error" : "business_error",
    });
    return respond(result, requestId);
  } catch (cause) {
    console.error("Profile API internal error", { requestId, cause });
    return respond(error("INTERNAL", "Profile lookup failed."), requestId);
  }
}
