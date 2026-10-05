import { randomUUID } from "node:crypto";
import type { StoryLookupResponse } from "@/lib/types";
import {
  ACTIVE_STORIES_CACHE_TTL_SECONDS,
  EMPTY_STORIES_CACHE_TTL_SECONDS,
  storiesCacheKey,
  type StoryCache,
} from "./cache";
import type { StoryProviderResult } from "./socialcrawl";

export interface StoryLookupResult extends StoryProviderResult {
  cacheHit: boolean;
}

const inFlight = new Map<string, Promise<StoryLookupResult>>();

function cachedResult(response: StoryLookupResponse): StoryLookupResult {
  return {
    response,
    cacheHit: true,
    providerCreditsUsed: 0,
    diagnostics: { dropped: 0, hasMore: false, total: null, pageSize: null },
  };
}

function inProgressFailure(): StoryLookupResult {
  return {
    response: { ok: false, error: { code: "PROVIDER_ERROR", message: "We couldn't load the stories right now. Please try again." } },
    cacheHit: false,
    providerCreditsUsed: null,
    diagnostics: { dropped: 0, hasMore: false, total: null, pageSize: null },
  };
}

async function getWithDistributedCache(
  username: string,
  dependencies: {
    cache: StoryCache;
    fetchStories: () => Promise<StoryProviderResult>;
    sleep?: (ms: number) => Promise<void>;
  },
): Promise<StoryLookupResult> {
  const key = storiesCacheKey(username);
  const cached = await dependencies.cache.get(key);
  if (cached?.ok) return cachedResult(cached);

  const token = randomUUID();
  const lockKey = `${key}:lock`;
  const acquired = await dependencies.cache.acquireLock(lockKey, token, 20_000);
  if (!acquired) {
    const sleep = dependencies.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await sleep(250);
      const filled = await dependencies.cache.get(key);
      if (filled?.ok) return cachedResult(filled);
    }
    return inProgressFailure();
  }

  try {
    const cachedAfterLock = await dependencies.cache.get(key);
    if (cachedAfterLock?.ok) return cachedResult(cachedAfterLock);
    const result = await dependencies.fetchStories();
    if (result.response.ok) {
      const ttl = result.response.status === "ACTIVE_STORIES"
        ? ACTIVE_STORIES_CACHE_TTL_SECONDS
        : EMPTY_STORIES_CACHE_TTL_SECONDS;
      await dependencies.cache.set(key, result.response, ttl);
    }
    return { ...result, cacheHit: false };
  } finally {
    await dependencies.cache.releaseLock(lockKey, token).catch(() => undefined);
  }
}

export function getStoriesWithCache(
  username: string,
  dependencies: {
    cache: StoryCache;
    fetchStories: () => Promise<StoryProviderResult>;
    sleep?: (ms: number) => Promise<void>;
  },
): Promise<StoryLookupResult> {
  const existing = inFlight.get(username);
  if (existing) return existing.then((result) => ({ ...result, cacheHit: true, providerCreditsUsed: 0 }));
  const lookup = getWithDistributedCache(username, dependencies).finally(() => inFlight.delete(username));
  inFlight.set(username, lookup);
  return lookup;
}
