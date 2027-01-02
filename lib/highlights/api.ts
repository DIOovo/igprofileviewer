import { PAID_VIEWER_CREDIT_COST } from "@/lib/entitlements/viewer-costs";
import { withLookupFeedback } from "@/lib/feedback/config";
import { requestChatgptGrant, CHATGPT_LIMIT_MESSAGE } from "@/lib/experiments/chatgpt";
import { reportChatgptQuery } from "@/lib/experiments/chatgpt-server";
import { createHmac, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createEntitlementStoreFromEnv } from "@/lib/entitlements/store";
import { resolveBillingIdentity, resolveAuthenticatedBillingIdentity } from "@/lib/entitlements/identity";
import { paidCreditLimit, PLAN_LIMITS } from "@/lib/entitlements/plans";
import type { BillingIdentity, UsageEntry, ViewerFreeAttemptReservation } from "@/lib/entitlements/types";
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
import type {
  HighlightDetailResponse,
  HighlightsErrorCode,
  HighlightsListResponse,
} from "@/lib/types";

type HighlightsResponse = HighlightsListResponse | HighlightDetailResponse;
type HighlightsOperation = Extract<UsageEntry["operation"], "highlights_list_lookup" | "highlight_detail_lookup">;

const PROVIDER_FAILURES = new Set<HighlightsErrorCode>([
  "UPSTREAM_TIMEOUT",
  "PROVIDER_ERROR",
  "UPSTREAM_UNAVAILABLE",
  "INSUFFICIENT_CREDITS",
  "CONFIGURATION_ERROR",
  "RATE_LIMITED",
  "NETWORK_ERROR",
  "INTERNAL",
]);

const FREE_VIEWER_PROVIDER_CALLS_PER_UTC_DAY = 100;

const STATUS: Record<HighlightsErrorCode, number> = {
  INVALID_USERNAME: 400,
  INVALID_HIGHLIGHT_ID: 400,
  PRIVATE_OR_UNAVAILABLE: 403,
  NO_HIGHLIGHTS: 404,
  HIGHLIGHT_UNAVAILABLE: 404,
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
  PROVIDER_ERROR: 502,
  UPSTREAM_UNAVAILABLE: 503,
  INSUFFICIENT_CREDITS: 503,
  CONFIGURATION_ERROR: 503,
  RATE_LIMITED: 429,
  NETWORK_ERROR: 502,
  INTERNAL: 500,
};

export function highlightsError(code: HighlightsErrorCode, message: string, pricingUrl?: string, actionUrl?: string): HighlightsResponse {
  return { ok: false, error: { code, message, ...(pricingUrl ? { pricingUrl } : {}), ...(actionUrl ? { actionUrl } : {}) } };
}

export function highlightsResponse(payload: HighlightsResponse, requestId: string, status?: number) {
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

function quotaError(identity: BillingIdentity): HighlightsResponse {
  if (identity.kind === "anonymous") {
    return highlightsError(
      "FREE_DAILY_LIMIT_REACHED",
      `You've used today's ${PLAN_LIMITS.free.dailyLookups} free lookups. See pricing for more capacity.`,
      "/pricing",
    );
  }
  if (identity.plan === "free") {
    return highlightsError(
      "MONTHLY_CREDIT_LIMIT_REACHED",
      "You've used all your credits. See pricing for more.",
      "/pricing",
    );
  }
  return highlightsError(
    "MONTHLY_CREDIT_LIMIT_REACHED",
    `You've used ${paidCreditLimit(identity.plan).toLocaleString("en-US")} lookups this month.`,
    "/pricing",
  );
}

export async function runHighlightsLookup<T extends HighlightsResponse>(options: {
  request: Request;
  turnstileToken: unknown;
  billingMode?: unknown;
  paymentMethod: unknown;
  operationId: unknown;
  passFlow:
    | { kind: "list" }
    | { kind: "detail"; listTarget: string };
  expectedAction: string;
  target: string;
  operation: HighlightsOperation;
  perform: (requestId: string, markProviderCalled: () => void, checkBudget: () => Promise<boolean>) => Promise<{ response: T; cacheHit: boolean; providerCreditsUsed: number | null }>;
}): Promise<Response> {
  const requestId = randomUUID();
  const billingMode = normalizeViewerBillingMode(options.billingMode);
  if (!billingMode) {
    return highlightsResponse(highlightsError("INVALID_PAYMENT_METHOD", "Choose free, credits, or a One-Time Pass."), requestId);
  }
  const paymentMethod = billingMode === "free" ? "credits" : normalizePaymentMethod(options.paymentMethod);
  if (billingMode !== "free" && !paymentMethod) {
    return highlightsResponse(highlightsError("INVALID_PAYMENT_METHOD", "Choose credits or a One-Time Pass."), requestId);
  }
  const passOperationId = paymentMethod === "pass"
    ? normalizePassOperationId(options.operationId)
    : null;
  if (paymentMethod === "pass" && !passOperationId) {
    return highlightsResponse(highlightsError("INVALID_PAYMENT_METHOD", "This Pass request is invalid."), requestId);
  }
  const store = createEntitlementStoreFromEnv();
  if (!store || !process.env.SOCIALCRAWL_API_KEY?.trim()
    || !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || !process.env.TURNSTILE_SECRET_KEY?.trim()) {
    return highlightsResponse(highlightsError("CONFIGURATION_ERROR", "Highlights lookup is not configured."), requestId);
  }

  const ip = requestIp(options.request);
  const secret = process.env.ENTITLEMENT_HASH_SECRET?.trim() || process.env.TURNSTILE_SECRET_KEY;
  const identityHash = hash(ip, secret);
  try {
    const verification = await verifyTurnstileToken(options.turnstileToken, process.env.TURNSTILE_SECRET_KEY, {
      expectedAction: options.expectedAction,
      remoteIp: ip,
    });
    if (!verification.ok) return highlightsResponse(verification as HighlightsResponse, requestId, verification.status);

    const tokenHash = hash(String(options.turnstileToken).trim(), secret);
    if (!(await store.claimTurnstileToken(tokenHash))) {
      return highlightsResponse(highlightsError("BOT_VERIFICATION_REQUIRED", "Please complete the verification and try again."), requestId);
    }
    if ((await store.incrementBaseRate(identityHash)) > 60) {
      return highlightsResponse(highlightsError("RATE_LIMITED", "Too many requests."), requestId);
    }

    const targetHash = hash(options.target, secret);

    const promotion = billingMode === "free" ? await requestChatgptGrant(options.request) : null;
    if (billingMode === "free" && options.operation === "highlight_detail_lookup" && !promotion) return highlightsResponse(highlightsError("AUTH_REQUIRED", "Choose Credits or a One-Time Pass to open this Highlight.", "/pricing"), requestId);
    if (billingMode === "free" && (options.operation === "highlights_list_lookup" || promotion)) {
      const identity = promotion ? { accountId: null, plan: "free" as const } : await resolveAuthenticatedBillingIdentity();
      if (!identity) {
        return highlightsResponse(highlightsError("AUTH_REQUIRED", "Sign in to use the daily free Highlights Viewer lookup.", undefined, "/auth/sign-in?returnTo=/highlights-viewer"), requestId);
      }

      const claimed = promotion
        ? await store.claimChatgptFreeAttempt!(promotion, identityHash, requestId)
        : await store.claimViewerFreeAttempt(identity.accountId!, identityHash, "highlights", requestId);
      if (!claimed.ok) {
        return highlightsResponse(highlightsError(
          "FREE_VIEWER_DAILY_LIMIT_REACHED",
          promotion ? CHATGPT_LIMIT_MESSAGE : claimed.reason === "in_progress"
            ? "A free Highlights Viewer lookup is already in progress."
            : "Your daily free Highlights Viewer lookup has been used. Choose Credits to continue.",
          "/pricing",
        ), requestId);
      }
      const freeAttempt: ViewerFreeAttemptReservation = claimed.reservation;

      const checkBudget = async (): Promise<boolean> => {
        if (!(await store.claimViewerFreeProviderCall(FREE_VIEWER_PROVIDER_CALLS_PER_UTC_DAY))) {
          await store.releaseViewerFreeAttempt(freeAttempt).catch(() => undefined);
          return false;
        }
        return true;
      };

      let providerCalled = false;
      let lookup: { response: T; cacheHit: boolean; providerCreditsUsed: number | null };
      try {
        lookup = await options.perform(requestId, () => { providerCalled = true; }, checkBudget);
      } catch (cause) {
        if (promotion || freeAttempt.feedbackBonusKey) await store.releaseViewerFreeAttempt(freeAttempt).catch(() => undefined);
        console.error("Highlights service threw", { requestId, operation: options.operation, cause });
        await store.recordUsage({
          requestId,
          accountId: identity.accountId,
          anonymousIdentityHash: promotion ? identityHash : null,
          usernameHash: targetHash,
          credits: 0,
          operation: options.operation,
          cacheHit: false,
          plan: identity.plan,
          allocations: [],
          providerCallPerformed: providerCalled,
          providerCreditsUsed: 0,
          outcome: "provider_error",
        });
        return highlightsResponse(highlightsError("INTERNAL", "Highlights lookup failed."), requestId);
      }

      if (!lookup.response.ok && lookup.response.error.code === "FREE_VIEWER_BUDGET_REACHED") {
        await store.recordUsage({
          requestId,
          accountId: identity.accountId,
          anonymousIdentityHash: promotion ? identityHash : null,
          usernameHash: targetHash,
          credits: 0,
          operation: options.operation,
          cacheHit: false,
          plan: identity.plan,
          allocations: [],
          providerCallPerformed: false,
          providerCreditsUsed: 0,
          outcome: "limit_reached",
        });
        return highlightsResponse(lookup.response, requestId);
      }

      await store.recordUsage({
        requestId,
        accountId: identity.accountId,
        anonymousIdentityHash: promotion ? identityHash : null,
        usernameHash: targetHash,
        credits: 0,
        operation: options.operation,
        cacheHit: lookup.cacheHit,
        plan: identity.plan,
        allocations: [],
        providerCallPerformed: providerCalled,
        providerCreditsUsed: lookup.providerCreditsUsed,
        outcome: lookup.response.ok ? "success" : "business_error",
      });
      if (promotion) await reportChatgptQuery(options.request, requestId, "highlights", lookup.response.ok ? "success" : "business_error");
      return withLookupFeedback(highlightsResponse(lookup.response, requestId), requestId);
    }

    const identity = await resolveBillingIdentity(identityHash, paymentMethod!);
    if (paymentMethod === "pass" && identity.kind !== "account") {
      return highlightsResponse(highlightsError("AUTH_REQUIRED", "Sign in before using a One-Time Pass.", "/pricing#one-time-pass"), requestId);
    }
    if (await isFreeTierBlocked(identity)) {
      return highlightsResponse(highlightsError("FREE_TIER_DISABLED", "Free tier is currently disabled. Please try again later."), requestId);
    }
    const passClaim = paymentMethod === "pass" && options.passFlow.kind === "detail"
      ? await store.claimHighlightPass(
          (identity as Extract<BillingIdentity, { kind: "account" }>).accountId,
          passOperationId!,
          hash(options.passFlow.listTarget, secret),
          targetHash,
        )
      : null;
    if (passClaim && !passClaim.ok) {
      const messages = {
        operation_in_progress: "This Highlight is already being opened. Wait for it to finish and try again.",
        different_detail: "Viewing another Highlight requires a new Pass. View the Highlights list again to start a new task.",
        expired: "This Pass reservation expired. View the Highlights list again to start a new task.",
        unauthorized: "This Highlight is not part of the reserved Pass task. View the Highlights list again.",
      } as const;
      return highlightsResponse(highlightsError(
        "PASS_OPERATION_CONFLICT",
        messages[passClaim.reason],
        "/pricing#one-time-pass",
      ), requestId);
    }
    const reserved = passClaim?.ok
      ? { ok: true as const, reservation: passClaim.reservation }
      : await reservePayment({
          store,
          identity,
          paymentMethod: paymentMethod!,
          requestId,
          operationId: passOperationId,
          operation: options.operation,
          requestFingerprint: targetHash,
          credits: PAID_VIEWER_CREDIT_COST.highlights,
        });
    if (!reserved.ok) {
      if (isPassReservationFailure(reserved)) {
        const conflict = reserved.reason !== "no_pass";
        return highlightsResponse(highlightsError(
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
        operation: options.operation,
        cacheHit: false,
        plan: identity.plan,
        allocations: [],
        providerCallPerformed: false,
        providerCreditsUsed: 0,
        outcome: "limit_reached",
      });
      return highlightsResponse(quotaError(identity), requestId);
    }

    let providerCalled = false;
    let lookup: { response: T; cacheHit: boolean; providerCreditsUsed: number | null };
    try {
      lookup = await options.perform(requestId, () => { providerCalled = true; }, async () => true);
    } catch (cause) {
      await store.release(reserved.reservation);
      console.error("Highlights service threw", { requestId, operation: options.operation, cause });
      return highlightsResponse(highlightsError("INTERNAL", "Highlights lookup failed."), requestId);
    }

    const providerFailure = !lookup.response.ok && PROVIDER_FAILURES.has(lookup.response.error.code);
    if (paymentMethod === "pass" && options.passFlow.kind === "list") {
      if (lookup.response.ok && "highlights" in lookup.response && lookup.response.highlights.length > 0) {
        try {
          await store.prepareHighlightsPass(
            reserved.reservation,
            lookup.response.highlights.map((highlight) => hash(highlight.id, secret)),
          );
        } catch (cause) {
          await store.release(reserved.reservation);
          throw cause;
        }
      } else {
        await store.release(reserved.reservation);
      }
    } else if (paymentMethod === "pass") {
      const replay = passClaim?.ok && passClaim.replay;
      if (!replay) {
        if (lookup.response.ok) await store.commit(reserved.reservation);
        else await store.release(reserved.reservation);
      }
    } else if (providerFailure) {
      await store.release(reserved.reservation);
    } else {
      await store.commit(reserved.reservation);
    }
    await store.recordUsage({
      requestId,
      accountId: identity.kind === "account" ? identity.accountId : null,
      anonymousIdentityHash: identity.kind === "anonymous" ? identity.identityHash : null,
      usernameHash: targetHash,
      credits: paymentMethod === "pass" || providerFailure ? 0 : PAID_VIEWER_CREDIT_COST.highlights,
      operation: options.operation,
      cacheHit: lookup.cacheHit,
      plan: identity.plan,
      allocations: reserved.reservation.allocations,
      providerCallPerformed: providerCalled,
      providerCreditsUsed: lookup.providerCreditsUsed,
      outcome: lookup.response.ok ? "success" : providerFailure ? "provider_error" : "business_error",
    });
    return highlightsResponse(lookup.response, requestId);
  } catch (cause) {
    console.error("Highlights API internal error", { requestId, operation: options.operation, cause });
    return highlightsResponse(highlightsError("INTERNAL", "Highlights lookup failed."), requestId);
  }
}
