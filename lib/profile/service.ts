import { randomUUID } from "node:crypto";
import type { ProfileResponse } from "../types";
import {
  PROFILE_CACHE_TTL_SECONDS,
  profileCacheKey,
  type ProfileCache,
} from "./cache";

const inFlight = new Map<string, Promise<ProfileResponse>>();

export interface ProfileLookupDependencies {
  cache: ProfileCache;
  fetchProfile: (
    username: string,
    cacheGeneration: string,
  ) => Promise<ProfileResponse>;
  sleep?: (milliseconds: number) => Promise<void>;
  onCacheEvent?: (
    event: "hit" | "miss" | "in_flight" | "hit_after_lock",
  ) => void;
}

export function getProfileWithCache(
  username: string,
  dependencies: ProfileLookupDependencies,
): Promise<ProfileResponse> {
  const existing = inFlight.get(username);
  if (existing) {
    dependencies.onCacheEvent?.("in_flight");
    return existing;
  }

  const lookup = getProfileWithDistributedCache(username, dependencies).finally(() => {
    inFlight.delete(username);
  });
  inFlight.set(username, lookup);
  return lookup;
}

export async function getProfileWithDistributedCache(
  username: string,
  dependencies: ProfileLookupDependencies,
): Promise<ProfileResponse> {
  const sleep =
    dependencies.sleep ??
    ((milliseconds: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
  const cacheKey = profileCacheKey(username);
  const lockKey = `${cacheKey}:lock`;

  const cached = await dependencies.cache.get(cacheKey);
  if (cached) {
    dependencies.onCacheEvent?.("hit");
    return cached;
  }
  dependencies.onCacheEvent?.("miss");

  const token = randomUUID();
  const acquired = await dependencies.cache.acquireLock(lockKey, token, 20_000);

  if (!acquired) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      await sleep(250);
      const filled = await dependencies.cache.get(cacheKey);
      if (filled) {
        dependencies.onCacheEvent?.("hit_after_lock");
        return filled;
      }
    }

    return {
      ok: false,
      error: {
        code: "UPSTREAM_ERROR",
        message: "Profile lookup is already in progress.",
      },
    };
  }

  try {
    const cachedAfterLock = await dependencies.cache.get(cacheKey);
    if (cachedAfterLock) {
      dependencies.onCacheEvent?.("hit_after_lock");
      return cachedAfterLock;
    }

    const response = await dependencies.fetchProfile(username, randomUUID());
    if (response.ok) {
      await dependencies.cache.set(
        cacheKey,
        response,
        PROFILE_CACHE_TTL_SECONDS,
      );
    }
    return response;
  } finally {
    await dependencies.cache.releaseLock(lockKey, token).catch(() => undefined);
  }
}
