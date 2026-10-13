import "server-only";

import { createDatabaseFromEnv } from "@/lib/db";

const CACHE_TTL_MS = 20_000; // 20 seconds

interface CacheEntry {
  value: boolean;
  timestamp: number;
}

const cache = new Map<string, CacheEntry>();

/**
 * Read a feature flag from the database with short-lived cache.
 * Fail-closed: returns false if database query fails, times out, or flag is missing.
 */
export async function getFeatureFlag(key: string): Promise<boolean> {
  const cached = cache.get(key);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.value;
  }

  const db = createDatabaseFromEnv();
  if (!db) {
    cache.set(key, { value: false, timestamp: Date.now() });
    return false;
  }

  try {
    const [row] = await db.query<{ enabled: boolean }>(
      `SELECT enabled FROM public.site_feature_flags WHERE key = $1`,
      [key],
    );

    const value = row?.enabled ?? false;
    cache.set(key, { value, timestamp: Date.now() });
    return value;
  } catch {
    cache.set(key, { value: false, timestamp: Date.now() });
    return false;
  }
}

/**
 * Check if free tier is enabled. Fail-closed.
 */
export async function isFreeTierEnabled(): Promise<boolean> {
  return getFeatureFlag("free_tier_enabled");
}

/**
 * Clear the feature flag cache (for testing).
 */
export function clearFeatureFlagCache(): void {
  cache.clear();
}
