import { randomUUID } from "node:crypto";
import type { InstagramProfile, ProfileResponse } from "../types";
import {
  PROFILE_CACHE_TTL_SECONDS,
  profileAboutCacheKey,
  profileCacheKey,
  type ProfileCache,
} from "./cache";
import { sanitizeProfileResponse } from "./ownership";
import { normalizeInstagramUsername } from "./username";
import type { ProfileProviderResult } from "./socialcrawl";

const inFlight = new Map<string, Promise<ProfileLookupResult>>();

export interface ProfileLookupResult extends ProfileProviderResult {
  cacheHit: boolean;
}

export interface ProfileLookupDependencies {
  cache: ProfileCache;
  fetchProfile: (
    username: string,
    cacheGeneration: string,
    cachedAbout?: InstagramProfile,
  ) => Promise<ProfileProviderResult>;
  sleep?: (milliseconds: number) => Promise<void>;
  onCacheEvent?: (
    event: "hit" | "miss" | "in_flight" | "hit_after_lock" | "about_hit",
  ) => void;
}

function isComplete(response: ProfileResponse | null): response is ProfileResponse & { ok: true } {
  return response?.ok === true && response.profile.recentPostsStatus !== "unavailable";
}

function partialProfile(response: ProfileResponse | null): InstagramProfile | undefined {
  return response?.ok === true && response.profile.recentPostsStatus === "unavailable"
    ? response.profile
    : undefined;
}

function cachedResult(response: ProfileResponse): ProfileLookupResult {
  return { response, providerCreditsUsed: 0, cacheHit: true };
}

export async function readCachedProfilePreview(
  username: string,
  cache: Pick<ProfileCache, "get">,
): Promise<ProfileLookupResult | null> {
  for (const key of [profileCacheKey(username), profileAboutCacheKey(username)]) {
    const response = await cache.get(key);
    if (response?.ok === false && (response.error?.code === "PRIVATE" || response.error?.code === "NOT_FOUND")) {
      return null;
    }
    if (response?.ok && normalizeInstagramUsername(response.profile?.username) === username
      && Array.isArray(response.profile.recentPosts)) {
      return cachedResult(sanitizeProfileResponse(username, response));
    }
  }
  return null;
}

export function getProfileWithCache(
  username: string,
  dependencies: ProfileLookupDependencies,
): Promise<ProfileLookupResult> {
  const existing = inFlight.get(username);
  if (existing) {
    dependencies.onCacheEvent?.("in_flight");
    return existing.then((result) => ({ ...result, cacheHit: true, providerCreditsUsed: 0 }));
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
): Promise<ProfileLookupResult> {
  const sleep =
    dependencies.sleep ??
    ((milliseconds: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
  const cacheKey = profileCacheKey(username);
  const aboutKey = profileAboutCacheKey(username);
  const lockKey = `${cacheKey}:lock`;

  const cached = sanitizeProfileResponse(username, await dependencies.cache.get(cacheKey));
  if (isComplete(cached)) {
    dependencies.onCacheEvent?.("hit");
    return cachedResult(cached);
  }
  dependencies.onCacheEvent?.("miss");

  const token = randomUUID();
  const acquired = await dependencies.cache.acquireLock(lockKey, token, 70_000);

  if (!acquired) {
    for (let attempt = 0; attempt < 280; attempt += 1) {
      await sleep(250);
      const filled = sanitizeProfileResponse(username, await dependencies.cache.get(cacheKey));
      if (isComplete(filled)) {
        dependencies.onCacheEvent?.("hit_after_lock");
        return cachedResult(filled);
      }
      if (attempt % 4 === 0) {
        const about = partialProfile(
          sanitizeProfileResponse(username, await dependencies.cache.get(aboutKey)),
        );
        if (about) {
          dependencies.onCacheEvent?.("about_hit");
          return { response: { ok: true, profile: about }, providerCreditsUsed: 0, cacheHit: true };
        }
      }
    }

    const about = partialProfile(
      sanitizeProfileResponse(username, await dependencies.cache.get(aboutKey)),
    );
    if (about) {
      dependencies.onCacheEvent?.("about_hit");
      return { response: { ok: true, profile: about }, providerCreditsUsed: 0, cacheHit: true };
    }

    return {
      response: {
        ok: false,
        error: {
          code: "UPSTREAM_ERROR",
          message: "Profile lookup is already in progress.",
        },
      },
      providerCreditsUsed: 0,
      cacheHit: false,
    };
  }

  try {
    const cachedAfterLock = sanitizeProfileResponse(
      username,
      await dependencies.cache.get(cacheKey),
    );
    if (isComplete(cachedAfterLock)) {
      dependencies.onCacheEvent?.("hit_after_lock");
      return cachedResult(cachedAfterLock);
    }

    const cachedAbout =
      partialProfile(cachedAfterLock) ??
      partialProfile(
        sanitizeProfileResponse(username, await dependencies.cache.get(aboutKey)),
      );
    if (cachedAbout) dependencies.onCacheEvent?.("about_hit");
    const result = await dependencies.fetchProfile(username, randomUUID(), cachedAbout);
    const response = sanitizeProfileResponse(username, result.response);
    if (response.ok) {
      if (response.profile.recentPostsStatus === "unavailable") {
        if (!cachedAbout) {
          await dependencies.cache.set(aboutKey, response, PROFILE_CACHE_TTL_SECONDS);
        }
      } else {
        const aboutAgeMs = cachedAbout
          ? Date.now() - Date.parse(cachedAbout.fetchedAt)
          : 0;
        const ttlSeconds = Number.isFinite(aboutAgeMs)
          ? Math.max(
              1,
              Math.ceil(
                PROFILE_CACHE_TTL_SECONDS - Math.max(0, aboutAgeMs) / 1_000,
              ),
            )
          : 1;
        await dependencies.cache.set(
          cacheKey,
          response,
          ttlSeconds,
        );
      }
    }
    return { ...result, response, cacheHit: false };
  } finally {
    await dependencies.cache.releaseLock(lockKey, token).catch(() => undefined);
  }
}
