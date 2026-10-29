import { randomUUID } from "node:crypto";
import type { CommentSort } from "@/lib/types";
import {
  COMMENTS_CACHE_TTL_SECONDS,
  commentsCacheKey,
  type CommentsCache,
} from "./cache";
import type { CommentsProviderResult, CommentsServiceResult } from "./types";

const inFlight = new Map<string, Promise<CommentsServiceResult>>();

export function getCommentsPageWithCache(
  shortcode: string,
  sort: CommentSort,
  cursor: string | null,
  dependencies: {
    cache: CommentsCache;
    fetchPage: () => Promise<CommentsProviderResult>;
    sleep?: (milliseconds: number) => Promise<void>;
  },
) {
  const key = commentsCacheKey(shortcode, sort, cursor);
  const existing = inFlight.get(key);
  if (existing) {
    return existing.then((result) => result.ok
      ? { ...result, cacheHit: true, providerCreditsUsed: 0 }
      : result);
  }
  const lookup = getWithDistributedCache(key, dependencies).finally(() => inFlight.delete(key));
  inFlight.set(key, lookup);
  return lookup;
}

async function getWithDistributedCache(
  key: string,
  dependencies: {
    cache: CommentsCache;
    fetchPage: () => Promise<CommentsProviderResult>;
    sleep?: (milliseconds: number) => Promise<void>;
  },
): Promise<CommentsServiceResult> {
  const cached = await dependencies.cache.get(key);
  if (cached) return { ok: true, page: cached, cacheHit: true, providerCreditsUsed: 0 };

  const lockToken = randomUUID();
  const lockKey = `${key}:lock`;
  const acquired = await dependencies.cache.acquireLock(lockKey, lockToken, 20_000);
  if (!acquired) {
    const sleep = dependencies.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await sleep(250);
      const filled = await dependencies.cache.get(key);
      if (filled) return { ok: true, page: filled, cacheHit: true, providerCreditsUsed: 0 };
    }
    return {
      ok: false,
      error: { code: "UPSTREAM_ERROR", message: "This comment page is already being loaded." },
      cacheHit: false,
      providerCreditsUsed: 0,
    };
  }

  try {
    const cachedAfterLock = await dependencies.cache.get(key);
    if (cachedAfterLock) {
      return { ok: true, page: cachedAfterLock, cacheHit: true, providerCreditsUsed: 0 };
    }
    const result = await dependencies.fetchPage();
    if (!result.ok) return { ...result, cacheHit: false };
    await dependencies.cache.set(key, result.page, COMMENTS_CACHE_TTL_SECONDS);
    return {
      ok: true,
      page: result.page,
      cacheHit: false,
      providerCreditsUsed: result.providerCreditsUsed ?? 0,
    };
  } finally {
    await dependencies.cache.releaseLock(lockKey, lockToken).catch(() => undefined);
  }
}
