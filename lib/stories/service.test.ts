import { describe, expect, it, vi } from "vitest";
import type { StoryLookupResponse } from "@/lib/types";
import type { StoryCache } from "./cache";
import { ACTIVE_STORIES_CACHE_TTL_SECONDS, EMPTY_STORIES_CACHE_TTL_SECONDS } from "./cache";
import { getStoriesWithCache } from "./service";

class FakeCache implements StoryCache {
  values = new Map<string, StoryLookupResponse>();
  locks = new Map<string, string>();
  writes: Array<{ key: string; ttl: number }> = [];
  async get(key: string) { return this.values.get(key) ?? null; }
  async set(key: string, value: StoryLookupResponse, ttl: number) { this.values.set(key, value); this.writes.push({ key, ttl }); }
  async acquireLock(key: string, token: string) { if (this.locks.has(key)) return false; this.locks.set(key, token); return true; }
  async releaseLock(key: string, token: string) { if (this.locks.get(key) === token) this.locks.delete(key); }
}

const active: StoryLookupResponse = {
  ok: true,
  status: "ACTIVE_STORIES",
  account: { username: "nasa" },
  stories: [{ id: "1", mediaType: "image", mediaUrl: "https://example.com/story.jpg", thumbnailUrl: null, durationSeconds: null, publishedAt: null, caption: null, author: null }],
};
const empty: StoryLookupResponse = { ok: true, status: "NO_ACTIVE_STORIES", account: { username: "instagram" }, stories: [] };
const diagnostics = { dropped: 0, hasMore: false, total: null, pageSize: 1 };

describe("Story cache service", () => {
  it("uses a 120-second active TTL and a 60-second empty TTL", async () => {
    const cache = new FakeCache();
    await getStoriesWithCache("nasa", { cache, fetchStories: async () => ({ response: active, providerCreditsUsed: 5, diagnostics }) });
    await getStoriesWithCache("instagram", { cache, fetchStories: async () => ({ response: empty, providerCreditsUsed: 0, diagnostics }) });
    expect(cache.writes).toEqual([
      { key: "stories:nasa", ttl: ACTIVE_STORIES_CACHE_TTL_SECONDS },
      { key: "stories:instagram", ttl: EMPTY_STORIES_CACHE_TTL_SECONDS },
    ]);
    expect(ACTIVE_STORIES_CACHE_TTL_SECONDS).toBe(120);
    expect(EMPTY_STORIES_CACHE_TTL_SECONDS).toBe(60);
  });

  it("serves active and empty cache hits without another provider request", async () => {
    const cache = new FakeCache();
    cache.values.set("stories:nasa", active);
    cache.values.set("stories:instagram", empty);
    const fetchStories = vi.fn();
    await expect(getStoriesWithCache("nasa", { cache, fetchStories })).resolves.toMatchObject({ cacheHit: true, response: active });
    await expect(getStoriesWithCache("instagram", { cache, fetchStories })).resolves.toMatchObject({ cacheHit: true, response: empty });
    expect(fetchStories).not.toHaveBeenCalled();
  });

  it("deduplicates ten concurrent cold lookups into one provider request", async () => {
    const cache = new FakeCache();
    const fetchStories = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { response: active, providerCreditsUsed: 5, diagnostics };
    });
    const results = await Promise.all(Array.from({ length: 10 }, () => getStoriesWithCache("nasa", { cache, fetchStories })));
    expect(fetchStories).toHaveBeenCalledTimes(1);
    expect(results.filter((result) => result.cacheHit)).toHaveLength(9);
  });

  it("does not cache provider failures", async () => {
    const cache = new FakeCache();
    const failure: StoryLookupResponse = { ok: false, error: { code: "PROVIDER_ERROR", message: "Unavailable" } };
    const fetchStories = vi.fn(async () => ({ response: failure, providerCreditsUsed: null, diagnostics }));
    await getStoriesWithCache("broken", { cache, fetchStories });
    await getStoriesWithCache("broken", { cache, fetchStories });
    expect(fetchStories).toHaveBeenCalledTimes(2);
    expect(cache.writes).toEqual([]);
  });
});
