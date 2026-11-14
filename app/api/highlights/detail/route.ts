import { createHighlightsCacheFromEnv } from "@/lib/highlights/cache";
import { highlightsError, highlightsResponse, runHighlightsLookup } from "@/lib/highlights/api";
import { normalizeHighlightId } from "@/lib/highlights/id";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import { getHighlightDetailWithCache } from "@/lib/highlights/service";
import { fetchSocialCrawlHighlightDetail } from "@/lib/highlights/socialcrawl";
import { TURNSTILE_HIGHLIGHT_DETAIL_ACTION } from "@/lib/security/turnstile-shared";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_REQUEST_BYTES = 4_096;

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return highlightsResponse(highlightsError("INVALID_HIGHLIGHT_ID", "This highlight is no longer available."), randomUUID());
  }
  const body = await request.json().catch(() => null) as {
    highlightId?: unknown;
    turnstileToken?: unknown;
    paymentMethod?: unknown;
    billingMode?: unknown;
    operationId?: unknown;
    username?: unknown;
  } | null;
  const highlightId = normalizeHighlightId(body?.highlightId);
  if (!highlightId) return highlightsResponse(highlightsError("INVALID_HIGHLIGHT_ID", "This highlight is no longer available."), randomUUID());
  const paymentMethod = body?.paymentMethod;
  const username = paymentMethod === "pass"
    ? normalizeInstagramUsername(body?.username)
    : null;
  if (paymentMethod === "pass" && !username) {
    return highlightsResponse(highlightsError(
      "INVALID_USERNAME",
      "View the Highlights list again before opening a Highlight with a Pass.",
    ), randomUUID());
  }
  const cache = createHighlightsCacheFromEnv();
  if (!cache) return highlightsResponse(highlightsError("CONFIGURATION_ERROR", "Highlights lookup is not configured."), randomUUID());

  return runHighlightsLookup({
    request,
    turnstileToken: body?.turnstileToken,
    billingMode: body?.billingMode === "free" ? "free" : "credits",
    paymentMethod: body?.paymentMethod,
    operationId: body?.operationId,
    expectedAction: TURNSTILE_HIGHLIGHT_DETAIL_ACTION,
    target: highlightId,
    operation: "highlight_detail_lookup",
    passFlow: paymentMethod === "pass"
      ? { kind: "detail", listTarget: username! }
      : { kind: "detail", listTarget: "" },
    perform: (requestId, markProviderCalled, checkBudget) => getHighlightDetailWithCache(highlightId, {
      cache,
      fetchDetail: async () => {
        if (!await checkBudget()) return { response: { ok: false as const, error: { code: "FREE_VIEWER_BUDGET_REACHED" as const, message: "Today's free viewer budget is fully used. Please try tomorrow or choose Credits.", pricingUrl: "/pricing" } }, providerCreditsUsed: 0 };
        markProviderCalled();
        return fetchSocialCrawlHighlightDetail(highlightId, requestId);
      },
    }),
  });
}
