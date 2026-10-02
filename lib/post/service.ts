import { randomUUID } from "node:crypto";
import type { PostLookupResponse } from "@/lib/types";
import { POST_CACHE_TTL_SECONDS, postCacheKey, type PostCache } from "./cache";

const inFlight = new Map<string, Promise<{ response: PostLookupResponse; cacheHit: boolean }>>();

export function getPostWithCache(
  shortcode: string,
  dependencies: { cache: PostCache; fetchPost: () => Promise<PostLookupResponse>; sleep?: (ms: number) => Promise<void> },
) {
  const existing = inFlight.get(shortcode);
  if (existing) return existing.then(({ response }) => ({ response, cacheHit: true }));
  const lookup = getPostWithDistributedCache(shortcode, dependencies).finally(() => inFlight.delete(shortcode));
  inFlight.set(shortcode, lookup);
  return lookup;
}

async function getPostWithDistributedCache(
  shortcode: string,
  dependencies: { cache: PostCache; fetchPost: () => Promise<PostLookupResponse>; sleep?: (ms: number) => Promise<void> },
) {
  const key = postCacheKey(shortcode);
  const cached = await dependencies.cache.get(key);
  if (cached?.ok) return { response: cached, cacheHit: true };

  const token = randomUUID();
  const lockKey = `${key}:lock`;
  const acquired = await dependencies.cache.acquireLock(lockKey, token, 20_000);
  if (!acquired) {
    const sleep = dependencies.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await sleep(250);
      const filled = await dependencies.cache.get(key);
      if (filled?.ok) return { response: filled, cacheHit: true };
    }
    return {
      response: { ok: false, error: { code: "UPSTREAM_ERROR", message: "Post lookup is already in progress." } } as PostLookupResponse,
      cacheHit: false,
    };
  }

  try {
    const cachedAfterLock = await dependencies.cache.get(key);
    if (cachedAfterLock?.ok) return { response: cachedAfterLock, cacheHit: true };
    const response = await dependencies.fetchPost();
    if (response.ok) await dependencies.cache.set(key, response, POST_CACHE_TTL_SECONDS);
    return { response, cacheHit: false };
  } finally {
    await dependencies.cache.releaseLock(lockKey, token).catch(() => undefined);
  }
}
