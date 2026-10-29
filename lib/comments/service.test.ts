import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCommentsPageWithCache } from "./service";
import type { CommentsCache } from "./cache";

const page = {
  postUrl: "https://www.instagram.com/p/ABC/",
  sort: "top" as const,
  comments: [],
  total: 0,
  nextCursor: null,
  hasMore: false,
};

describe("comments cache service", () => {
  let cache: CommentsCache;

  beforeEach(() => {
    cache = {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
      acquireLock: vi.fn().mockResolvedValue(true),
      releaseLock: vi.fn().mockResolvedValue(undefined),
      getOperationResponse: vi.fn().mockResolvedValue(null),
      setOperationResponse: vi.fn().mockResolvedValue(undefined),
    };
  });

  it("caches a successful page for 300 seconds", async () => {
    const fetchPage = vi.fn().mockResolvedValue({ ok: true, page, providerCreditsUsed: 5 });
    const result = await getCommentsPageWithCache("ABC", "top", null, { cache, fetchPage });
    expect(result).toMatchObject({ ok: true, cacheHit: false, providerCreditsUsed: 5 });
    expect(cache.set).toHaveBeenCalledWith("instagram-post-comments:ABC:top:first", page, 300);
  });

  it("serves a cached page without calling the provider", async () => {
    vi.mocked(cache.get).mockResolvedValue(page);
    const fetchPage = vi.fn();
    const result = await getCommentsPageWithCache("ABC", "recent", "cursor", { cache, fetchPage });
    expect(result).toMatchObject({ ok: true, cacheHit: true, providerCreditsUsed: 0 });
    expect(fetchPage).not.toHaveBeenCalled();
  });
});
