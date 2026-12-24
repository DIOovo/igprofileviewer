import type { HighlightDetailResponse, HighlightsListResponse } from "@/lib/types";
import { createInstagramLookupCacheFromEnv, type InstagramLookupCache } from "@/lib/instagram/lookup-cache";

type HighlightsCacheValue = HighlightsListResponse | HighlightDetailResponse;
export type HighlightsCache = InstagramLookupCache<HighlightsCacheValue>;

// Covers refresh reasonably quickly; detail media URLs are signed and therefore cached more briefly.
export const HIGHLIGHTS_LIST_CACHE_TTL_SECONDS = 10 * 60;
export const HIGHLIGHT_DETAIL_CACHE_TTL_SECONDS = 5 * 60;

export function highlightsListCacheKey(username: string) {
  return `instagram-highlights:list:${username}`;
}

export function highlightDetailCacheKey(highlightId: string) {
  return `instagram-highlights:detail:${highlightId}`;
}

export function createHighlightsCacheFromEnv(): HighlightsCache | null {
  return createInstagramLookupCacheFromEnv<HighlightsCacheValue>();
}
