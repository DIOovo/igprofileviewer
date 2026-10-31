import { describe, expect, it, vi } from "vitest";
import {
  fetchSocialCrawlHighlightDetail,
  fetchSocialCrawlHighlightsList,
  mapSocialCrawlHighlightDetail,
  mapSocialCrawlHighlightsList,
} from "./socialcrawl";

const listPayload = {
  success: true,
  data: {
    items: [{
      post: {
        id: "highlight:18067016518767507",
        content: { text: "Artemis", thumbnail_url: "https://scontent.cdninstagram.com/v/cover.jpg" },
        ext: { item_count: 31 },
      },
    }],
  },
};

const detailPayload = {
  success: true,
  data: {
    items: [{
      post: {
        id: "story-1",
        content: {
          media_urls: ["https://scontent.cdninstagram.com/v/video.mp4?oe=123"],
          thumbnail_url: "https://scontent.cdninstagram.com/v/thumb.jpg?oe=123",
          duration_seconds: 8.4,
          text: null,
        },
        author: { username: "nasa", display_name: "NASA", avatar_url: "https://example.com/avatar.jpg", verified: true },
        published_at: "2026-08-14T20:01:26.000Z",
        ext: { media_type: "video" },
      },
    }],
  },
};

function response(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

describe("SocialCrawl highlights adapter", () => {
  it("maps only the supported list fields", () => {
    expect(mapSocialCrawlHighlightsList(listPayload, "nasa")).toEqual({
      ok: true,
      username: "nasa",
      highlights: [{ id: "18067016518767507", title: "Artemis", coverUrl: "https://scontent.cdninstagram.com/v/cover.jpg", itemCount: 31 }],
    });
  });

  it("returns NO_HIGHLIGHTS for an empty successful list", () => {
    expect(mapSocialCrawlHighlightsList({ success: true, data: { items: [] } }, "empty")).toMatchObject({
      ok: false,
      error: { code: "NO_HIGHLIGHTS" },
    });
  });

  it("maps supported detail fields while keeping caption optional", () => {
    expect(mapSocialCrawlHighlightDetail(detailPayload, "18067016518767507")).toEqual({
      ok: true,
      highlightId: "18067016518767507",
      items: [{
        id: "story-1",
        mediaUrl: "https://scontent.cdninstagram.com/v/video.mp4?oe=123",
        thumbnailUrl: "https://scontent.cdninstagram.com/v/thumb.jpg?oe=123",
        mediaType: "video",
        publishedAt: "2026-08-14T20:01:26.000Z",
        durationSeconds: 8.4,
        caption: null,
        authorUsername: "nasa",
        authorDisplayName: "NASA",
        authorAvatarUrl: "https://example.com/avatar.jpg",
        authorVerified: true,
      }],
    });
  });

  it("uses the list and detail paths with separate idempotency keys", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(response(listPayload))
      .mockResolvedValueOnce(response(detailPayload));
    await fetchSocialCrawlHighlightsList("nasa", "list-request", { apiKey: "key", fetchImpl });
    await fetchSocialCrawlHighlightDetail("18067016518767507", "detail-request", { apiKey: "key", fetchImpl });

    const [listUrl, listInit] = fetchImpl.mock.calls[0] as [URL, RequestInit];
    const [detailUrl, detailInit] = fetchImpl.mock.calls[1] as [URL, RequestInit];
    expect(listUrl.pathname).toBe("/v1/instagram/highlights");
    expect(listUrl.searchParams.get("handle")).toBe("nasa");
    expect(detailUrl.pathname).toBe("/v1/instagram/highlight/detail");
    expect(detailUrl.searchParams.get("id")).toBe("18067016518767507");
    expect((listInit.headers as Record<string, string>)["Idempotency-Key"])
      .not.toBe((detailInit.headers as Record<string, string>)["Idempotency-Key"]);
  });

  it("reuses one idempotency key when retrying the same list operation", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(response({ error: { type: "SERVICE_UNAVAILABLE" } }, 503))
      .mockResolvedValueOnce(response(listPayload));
    await fetchSocialCrawlHighlightsList("nasa", "request", { apiKey: "key", fetchImpl, sleep: async () => undefined });
    const first = (fetchImpl.mock.calls[0][1] as RequestInit).headers as Record<string, string>;
    const second = (fetchImpl.mock.calls[1][1] as RequestInit).headers as Record<string, string>;
    expect(first["Idempotency-Key"]).toBe(second["Idempotency-Key"]);
  });

  it("normalizes private list and unavailable detail failures", async () => {
    const privateFetch = vi.fn().mockResolvedValue(response({ error: { type: "ACCOUNT_PRIVATE" } }, 404));
    await expect(fetchSocialCrawlHighlightsList("private", "request", { apiKey: "key", fetchImpl: privateFetch, maxRetries: 0 }))
      .resolves.toMatchObject({ response: { ok: false, error: { code: "PRIVATE_OR_UNAVAILABLE" } } });
    const missingFetch = vi.fn().mockResolvedValue(response({ error: { type: "RESOURCE_NOT_FOUND" } }, 404));
    await expect(fetchSocialCrawlHighlightDetail("123", "request", { apiKey: "key", fetchImpl: missingFetch, maxRetries: 0 }))
      .resolves.toMatchObject({ response: { ok: false, error: { code: "HIGHLIGHT_UNAVAILABLE" } } });
  });
});
