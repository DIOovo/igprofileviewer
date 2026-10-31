import { createHighlightsCacheFromEnv } from "@/lib/highlights/cache";
import { highlightsError, highlightsResponse, runHighlightsLookup } from "@/lib/highlights/api";
import { getHighlightsListWithCache } from "@/lib/highlights/service";
import { fetchSocialCrawlHighlightsList } from "@/lib/highlights/socialcrawl";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import { TURNSTILE_HIGHLIGHTS_LIST_ACTION } from "@/lib/security/turnstile-shared";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_REQUEST_BYTES = 4_096;

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return highlightsResponse(highlightsError("INVALID_USERNAME", "Enter a valid Instagram username."), randomUUID());
  }
  const body = await request.json().catch(() => null) as {
    input?: unknown;
    turnstileToken?: unknown;
    billingMode?: unknown;
    paymentMethod?: unknown;
    operationId?: unknown;
  } | null;
  const username = normalizeInstagramUsername(body?.input);
  if (!username) return highlightsResponse(highlightsError("INVALID_USERNAME", "Enter a valid Instagram username."), randomUUID());
  const cache = createHighlightsCacheFromEnv();
  if (!cache) return highlightsResponse(highlightsError("CONFIGURATION_ERROR", "Highlights lookup is not configured."), randomUUID());

  return runHighlightsLookup({
    request,
    turnstileToken: body?.turnstileToken,
    billingMode: body?.billingMode,
    paymentMethod: body?.paymentMethod,
    operationId: body?.operationId,
    expectedAction: TURNSTILE_HIGHLIGHTS_LIST_ACTION,
    target: username,
    operation: "highlights_list_lookup",
    passFlow: { kind: "list" },
    perform: (requestId, markProviderCalled, checkBudget) => getHighlightsListWithCache(username, {
      cache,
      fetchList: async () => {
        if (!(await checkBudget())) {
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
        markProviderCalled();
        return fetchSocialCrawlHighlightsList(username, requestId);
      },
    }),
  });
}
