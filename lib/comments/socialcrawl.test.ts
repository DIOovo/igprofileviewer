import { describe, expect, it, vi } from "vitest";
import { fetchSocialCrawlComments, mapSocialCrawlComments } from "./socialcrawl";

const payload = {
  success: true,
  credits_used: 5,
  data: {
    total: 120,
    dropped: 0,
    next_cursor: "cursor-2",
    items: [{
      comment: {
        id: "comment-1",
        post_id: "post-1",
        text: "Useful public comment",
        url: "https://www.instagram.com/p/ABC/c/comment-1/",
        published_at: "2026-10-29T10:00:00Z",
        author: {
          username: "public-user",
          display_name: null,
          avatar_url: "https://scontent.cdninstagram.com/avatar.jpg",
          verified: false,
        },
        engagement: { likes: 7, replies: 2 },
        flags: { liked_by_creator: true },
      },
    }],
  },
  pagination: { next_cursor: "cursor-2", has_more: true, page_size: 1 },
};

describe("SocialCrawl comments adapter", () => {
  it("maps documented comment fields without inventing a display name", () => {
    expect(mapSocialCrawlComments(payload, "https://www.instagram.com/p/ABC/", "top")).toEqual({
      ok: true,
      providerCreditsUsed: 5,
      page: {
        postUrl: "https://www.instagram.com/p/ABC/",
        sort: "top",
        total: 120,
        nextCursor: "cursor-2",
        hasMore: true,
        comments: [{
          id: "comment-1",
          text: "Useful public comment",
          url: "https://www.instagram.com/p/ABC/c/comment-1/",
          author: {
            username: "public-user",
            displayName: null,
            avatarUrl: "https://scontent.cdninstagram.com/avatar.jpg",
            verified: false,
          },
          publishedAt: "2026-10-29T10:00:00Z",
          likeCount: 7,
          replyCount: 2,
          likedByCreator: true,
        }],
      },
    });
  });

  it("sends one-page, no-judgment, five-credit bounded requests", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 }));
    const result = await fetchSocialCrawlComments(
      "https://www.instagram.com/p/ABC/",
      "recent",
      "next-cursor",
      "lookup",
      { apiKey: "test-key", fetchImpl, maxRetries: 0 },
    );
    expect(result.ok).toBe(true);
    const url = new URL(String(fetchImpl.mock.calls[0][0]));
    expect(url.pathname).toBe("/v1/instagram/post/comments");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      url: "https://www.instagram.com/p/ABC/",
      sort: "recent",
      cursor: "next-cursor",
      scan_pages: "1",
      judgments: "off",
      max_credits: "5",
      safe_url: "true",
    });
  });

  it("reuses one idempotency key only for explicit retryable responses", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { type: "SERVICE_UNAVAILABLE" } }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(payload), { status: 200 }));
    await fetchSocialCrawlComments("https://www.instagram.com/p/ABC/", "top", null, "lookup", {
      apiKey: "test-key",
      fetchImpl,
      sleep: vi.fn(),
    });
    const first = new Headers(fetchImpl.mock.calls[0][1].headers).get("Idempotency-Key");
    const second = new Headers(fetchImpl.mock.calls[1][1].headers).get("Idempotency-Key");
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(second).toBe(first);
  });

  it("does not retry an ambiguous network failure", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("network lost"));
    const result = await fetchSocialCrawlComments("https://www.instagram.com/p/ABC/", "top", null, "lookup", {
      apiKey: "test-key",
      fetchImpl,
    });
    expect(result).toMatchObject({ ok: false, error: { code: "NETWORK_ERROR" } });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
