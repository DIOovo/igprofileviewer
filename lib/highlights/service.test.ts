import { describe, expect, it, vi } from "vitest";
import type { HighlightsCache } from "./cache";
import {
  HIGHLIGHT_DETAIL_CACHE_TTL_SECONDS,
  HIGHLIGHTS_LIST_CACHE_TTL_SECONDS,
} from "./cache";
import { getHighlightDetailWithCache, getHighlightsListWithCache } from "./service";
import type { HighlightDetailResponse, HighlightsListResponse } from "@/lib/types";

class FakeCache implements HighlightsCache {
  values = new Map<string, HighlightsListResponse | HighlightDetailResponse>();
  locks = new Map<string, string>();
  writes: Array<{ key: string; ttl: number }> = [];
  async get(key: string) { return this.values.get(key) ?? null; }
  async set(key: string, value: HighlightsListResponse | HighlightDetailResponse, ttl: number) { this.values.set(key, value); this.writes.push({ key, ttl }); }
  async acquireLock(key: string, token: string) { if (this.locks.has(key)) return false; this.locks.set(key, token); return true; }
  async releaseLock(key: string, token: string) { if (this.locks.get(key) === token) this.locks.delete(key); }
}

const list: HighlightsListResponse = { ok: true, username: "nasa", highlights: [{ id: "123", title: "Space", coverUrl: null, itemCount: 2 }] };
const detail: HighlightDetailResponse = { ok: true, highlightId: "123", items: [{ id: "1", mediaUrl: null, thumbnailUrl: null, mediaType: "image", publishedAt: null, durationSeconds: null, caption: null, authorUsername: "nasa", authorDisplayName: null, authorAvatarUrl: null, authorVerified: true }] };

describe("highlights cache service", () => {
  it("uses short list and detail TTLs and serves subsequent cache hits", async () => {
    const cache = new FakeCache();
    const fetchList = vi.fn().mockResolvedValue({ response: list, providerCreditsUsed: null });
    const fetchDetail = vi.fn().mockResolvedValue({ response: detail, providerCreditsUsed: null });
    await getHighlightsListWithCache("nasa", { cache, fetchList });
    await getHighlightsListWithCache("nasa", { cache, fetchList });
    await getHighlightDetailWithCache("123", { cache, fetchDetail });
    await getHighlightDetailWithCache("123", { cache, fetchDetail });
    expect(fetchList).toHaveBeenCalledTimes(1);
    expect(fetchDetail).toHaveBeenCalledTimes(1);
    expect(cache.writes).toEqual([
      { key: "instagram-highlights:list:nasa", ttl: HIGHLIGHTS_LIST_CACHE_TTL_SECONDS },
      { key: "instagram-highlights:detail:123", ttl: HIGHLIGHT_DETAIL_CACHE_TTL_SECONDS },
    ]);
    expect(HIGHLIGHT_DETAIL_CACHE_TTL_SECONDS).toBeLessThan(HIGHLIGHTS_LIST_CACHE_TTL_SECONDS);
  });

  it("deduplicates concurrent cold list and detail lookups", async () => {
    const cache = new FakeCache();
    const fetchList = vi.fn(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); return { response: list, providerCreditsUsed: null }; });
    const fetchDetail = vi.fn(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); return { response: detail, providerCreditsUsed: null }; });
    await Promise.all(Array.from({ length: 10 }, () => getHighlightsListWithCache("nasa", { cache, fetchList })));
    await Promise.all(Array.from({ length: 10 }, () => getHighlightDetailWithCache("123", { cache, fetchDetail })));
    expect(fetchList).toHaveBeenCalledTimes(1);
    expect(fetchDetail).toHaveBeenCalledTimes(1);
  });

  it("does not cache failures", async () => {
    const cache = new FakeCache();
    const failure: HighlightsListResponse = { ok: false, error: { code: "PROVIDER_ERROR", message: "Unavailable" } };
    const fetchList = vi.fn().mockResolvedValue({ response: failure, providerCreditsUsed: null });
    await getHighlightsListWithCache("nasa", { cache, fetchList });
    await getHighlightsListWithCache("nasa", { cache, fetchList });
    expect(fetchList).toHaveBeenCalledTimes(2);
    expect(cache.writes).toEqual([]);
  });
});
