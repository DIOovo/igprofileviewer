import { createHmac, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createEntitlementStoreFromEnv } from "@/lib/entitlements/store";
import { resolveBillingIdentity } from "@/lib/entitlements/identity";
import { paidCreditLimit, PLAN_LIMITS } from "@/lib/entitlements/plans";
import type { BillingIdentity, UsageEntry } from "@/lib/entitlements/types";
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
  MONTHLY_CREDIT_LIMIT_REACHED: 402,
  UPSTREAM_TIMEOUT: 504,
  PROVIDER_ERROR: 502,
  UPSTREAM_UNAVAILABLE: 503,
  INSUFFICIENT_CREDITS: 503,
  CONFIGURATION_ERROR: 503,
  RATE_LIMITED: 429,
  NETWORK_ERROR: 502,
  INTERNAL: 500,
};

export function highlightsError(code: HighlightsErrorCode, message: string, pricingUrl?: string): HighlightsResponse {
  return { ok: false, error: { code, message, ...(pricingUrl ? { pricingUrl } : {}) } };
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
  expectedAction: string;
  target: string;
  operation: HighlightsOperation;
  perform: (requestId: string, markProviderCalled: () => void) => Promise<{ response: T; cacheHit: boolean }>;
}): Promise<Response> {
  const requestId = randomUUID();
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

    const identity = await resolveBillingIdentity(identityHash);
    if (await isFreeTierBlocked(identity)) {
      return highlightsResponse(highlightsError("FREE_TIER_DISABLED", "Free tier is currently disabled. Please try again later."), requestId);
    }
    const reserved = await store.reserve(identity, requestId, 1);
    if (!reserved.ok) {
      await store.recordUsage({
        requestId,
        accountId: identity.kind === "account" ? identity.accountId : null,
        anonymousIdentityHash: identity.kind === "anonymous" ? identity.identityHash : null,
        usernameHash: hash(options.target, secret),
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
    let lookup: { response: T; cacheHit: boolean };
    try {
      lookup = await options.perform(requestId, () => { providerCalled = true; });
    } catch (cause) {
      await store.release(reserved.reservation);
      console.error("Highlights service threw", { requestId, operation: options.operation, cause });
      return highlightsResponse(highlightsError("INTERNAL", "Highlights lookup failed."), requestId);
    }

    const providerFailure = !lookup.response.ok && PROVIDER_FAILURES.has(lookup.response.error.code);
    if (providerFailure) await store.release(reserved.reservation);
    else await store.commit(reserved.reservation);
    await store.recordUsage({
      requestId,
      accountId: identity.kind === "account" ? identity.accountId : null,
      anonymousIdentityHash: identity.kind === "anonymous" ? identity.identityHash : null,
      usernameHash: hash(options.target, secret),
      credits: providerFailure ? 0 : 1,
      operation: options.operation,
      cacheHit: lookup.cacheHit,
      plan: identity.plan,
      allocations: reserved.reservation.allocations,
      providerCallPerformed: providerCalled,
      providerCreditsUsed: providerCalled ? null : 0,
      outcome: lookup.response.ok ? "success" : providerFailure ? "provider_error" : "business_error",
    });
    return highlightsResponse(lookup.response, requestId);
  } catch (cause) {
    console.error("Highlights API internal error", { requestId, operation: options.operation, cause });
    return highlightsResponse(highlightsError("INTERNAL", "Highlights lookup failed."), requestId);
  }
}
