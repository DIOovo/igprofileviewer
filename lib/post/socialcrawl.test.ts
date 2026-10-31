import { describe, expect, it, vi } from "vitest";
import { fetchSocialCrawlPost, mapSocialCrawlPost } from "./socialcrawl";

const payload = {
  success: true,
  data: {
    post: {
      id: "3963765146907609231",
      url: "https://www.instagram.com/reel/DcCH2ZygIiP/",
      content: { text: "NASA caption", thumbnail_url: "https://scontent.cdninstagram.com/v/example.jpg", media_urls: "https://scontent.cdninstagram.com/v/example.mp4" },
      author: { username: "nasa", display_name: "NASA" },
      engagement: { likes: 99993, comments: 1070 },
      published_at: "2026-08-14T20:01:26.000Z",
      ext: { media_type: "video" },
      flags: { deleted: false },
    },
  },
};

describe("SocialCrawl single-post adapter", () => {
  it("maps only the documented post fields", () => {
    expect(mapSocialCrawlPost(payload)).toEqual({
      response: {
        ok: true,
        post: {
          id: "3963765146907609231",
          url: "https://www.instagram.com/reel/DcCH2ZygIiP/",
          caption: "NASA caption",
          thumbnailUrl: "https://scontent.cdninstagram.com/v/example.jpg",
          mediaUrl: "https://scontent.cdninstagram.com/v/example.mp4",
          mediaType: "video",
          authorUsername: "nasa",
          authorDisplayName: "NASA",
          publishedAt: "2026-08-14T20:01:26.000Z",
          likeCount: 99993,
          commentCount: 1070,
        },
      },
      providerCreditsUsed: null,
    });
  });

  it("distinguishes a deleted post", () => {
    expect(mapSocialCrawlPost({ ...payload, data: { post: { ...payload.data.post, flags: { deleted: true } } } })).toEqual({
      response: {
        ok: false,
        error: { code: "DELETED", message: "This Instagram post has been deleted." },
      },
      providerCreditsUsed: null,
    });
  });

  it("reuses one idempotency key across a retry", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { type: "SERVICE_UNAVAILABLE" } }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(payload), { status: 200 }));
    const result = await fetchSocialCrawlPost("https://www.instagram.com/reel/DcCH2ZygIiP/", "lookup", {
      apiKey: "test-key", fetchImpl, sleep: vi.fn(), maxRetries: 1,
    });
    expect(result.response.ok).toBe(true);
    const firstKey = new Headers(fetchImpl.mock.calls[0][1].headers).get("Idempotency-Key");
    const secondKey = new Headers(fetchImpl.mock.calls[1][1].headers).get("Idempotency-Key");
    expect(firstKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(secondKey).toBe(firstKey);
  });

  it("maps private or unavailable provider errors without retrying", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { type: "PRIVATE_POST" } }), { status: 403 }));
    const result = await fetchSocialCrawlPost("https://www.instagram.com/p/private/", "lookup", { apiKey: "test-key", fetchImpl });
    expect(result.response).toMatchObject({ ok: false, error: { code: "PRIVATE_OR_UNAVAILABLE" } });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
