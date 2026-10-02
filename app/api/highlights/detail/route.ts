import { createHighlightsCacheFromEnv } from "@/lib/highlights/cache";
import { highlightsError, highlightsResponse, runHighlightsLookup } from "@/lib/highlights/api";
import { normalizeHighlightId } from "@/lib/highlights/id";
import { getHighlightDetailWithCache } from "@/lib/highlights/service";
import { fetchSocialCrawlHighlightDetail } from "@/lib/highlights/socialcrawl";
import { TURNSTILE_HIGHLIGHT_DETAIL_ACTION } from "@/lib/security/turnstile-shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_REQUEST_BYTES = 4_096;

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return highlightsResponse(highlightsError("INVALID_HIGHLIGHT_ID", "This highlight is no longer available."), randomUUID());
  }
  const body = await request.json().catch(() => null) as { highlightId?: unknown; turnstileToken?: unknown } | null;
  const highlightId = normalizeHighlightId(body?.highlightId);
  if (!highlightId) return highlightsResponse(highlightsError("INVALID_HIGHLIGHT_ID", "This highlight is no longer available."), randomUUID());
  const cache = createHighlightsCacheFromEnv();
  if (!cache) return highlightsResponse(highlightsError("CONFIGURATION_ERROR", "Highlights lookup is not configured."), randomUUID());

  return runHighlightsLookup({
    request,
    turnstileToken: body?.turnstileToken,
    expectedAction: TURNSTILE_HIGHLIGHT_DETAIL_ACTION,
    target: highlightId,
    operation: "highlight_detail_lookup",
    perform: (requestId, markProviderCalled) => getHighlightDetailWithCache(highlightId, {
      cache,
      fetchDetail: () => {
        markProviderCalled();
        return fetchSocialCrawlHighlightDetail(highlightId, requestId);
      },
    }),
  });
}
import { randomUUID } from "node:crypto";
