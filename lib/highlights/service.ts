import { randomUUID } from "node:crypto";
import type { HighlightDetailResponse, HighlightsListResponse } from "@/lib/types";
import {
  HIGHLIGHT_DETAIL_CACHE_TTL_SECONDS,
  HIGHLIGHTS_LIST_CACHE_TTL_SECONDS,
  highlightDetailCacheKey,
  highlightsListCacheKey,
  type HighlightsCache,
} from "./cache";

type LookupResult<T> = { response: T; cacheHit: boolean };
const listInFlight = new Map<string, Promise<LookupResult<HighlightsListResponse>>>();
const detailInFlight = new Map<string, Promise<LookupResult<HighlightDetailResponse>>>();

async function withDistributedCache<T extends HighlightsListResponse | HighlightDetailResponse>(
  key: string,
  cache: HighlightsCache,
  fetchValue: () => Promise<T>,
  ttlSeconds: number,
  sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<LookupResult<T>> {
  const cached = await cache.get(key) as T | null;
  if (cached?.ok) return { response: cached, cacheHit: true };

  const token = randomUUID();
  const lockKey = `${key}:lock`;
  const acquired = await cache.acquireLock(lockKey, token, 20_000);
  if (!acquired) {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await sleep(250);
      const filled = await cache.get(key) as T | null;
      if (filled?.ok) return { response: filled, cacheHit: true };
    }
    return {
      response: { ok: false, error: { code: "PROVIDER_ERROR", message: "This lookup is already in progress." } } as T,
      cacheHit: false,
    };
  }

  try {
    const cachedAfterLock = await cache.get(key) as T | null;
    if (cachedAfterLock?.ok) return { response: cachedAfterLock, cacheHit: true };
    const response = await fetchValue();
    if (response.ok) await cache.set(key, response, ttlSeconds);
    return { response, cacheHit: false };
  } finally {
    await cache.releaseLock(lockKey, token).catch(() => undefined);
  }
}

export function getHighlightsListWithCache(
  username: string,
  dependencies: { cache: HighlightsCache; fetchList: () => Promise<HighlightsListResponse>; sleep?: (ms: number) => Promise<void> },
) {
  const existing = listInFlight.get(username);
  if (existing) return existing.then(({ response }) => ({ response, cacheHit: true }));
  const lookup = withDistributedCache(
    highlightsListCacheKey(username), dependencies.cache, dependencies.fetchList,
    HIGHLIGHTS_LIST_CACHE_TTL_SECONDS, dependencies.sleep,
  ).finally(() => listInFlight.delete(username));
  listInFlight.set(username, lookup);
  return lookup;
}

export function getHighlightDetailWithCache(
  highlightId: string,
  dependencies: { cache: HighlightsCache; fetchDetail: () => Promise<HighlightDetailResponse>; sleep?: (ms: number) => Promise<void> },
) {
  const existing = detailInFlight.get(highlightId);
  if (existing) return existing.then(({ response }) => ({ response, cacheHit: true }));
  const lookup = withDistributedCache(
    highlightDetailCacheKey(highlightId), dependencies.cache, dependencies.fetchDetail,
    HIGHLIGHT_DETAIL_CACHE_TTL_SECONDS, dependencies.sleep,
  ).finally(() => detailInFlight.delete(highlightId));
  detailInFlight.set(highlightId, lookup);
  return lookup;
}
