import { describe, expect, it, vi } from "vitest";
import { fetchSocialCrawlStories, mapSocialCrawlStories } from "./socialcrawl";

const p0Fixture = {
  success: true,
  data: {
    items: [
      {
        post: {
          id: "4000496972519226039",
          content: {
            text: null,
            media_urls: "https://scontent-ord5-1.cdninstagram.com/story.mp4?signature=test",
            thumbnail_url: "https://scontent-ord5-1.cdninstagram.com/thumb.jpg?signature=test",
            duration_seconds: 8.5,
          },
          author: { username: "janhvikapoor", display_name: "Janhvi Kapoor", verified: true },
          published_at: "2026-10-04T12:20:21.000Z",
          ext: { media_type: "video", published_at_epoch: 1791116421, coauthors: [] },
        },
        computed: {},
      },
      {
        post: {
          id: "4000531432989628339",
          content: {
            text: "Public Story text",
            media_urls: ["https://scontent-ord5-1.cdninstagram.com/story.jpg?signature=test"],
            thumbnail_url: null,
            duration_seconds: null,
          },
          author: { username: "janhvikapoor", display_name: "Janhvi Kapoor", verified: true },
          published_at: "2026-10-04T13:28:51.000Z",
          ext: { media_type: "image", published_at_epoch: 1791120531, coauthors: [] },
        },
        computed: {},
      },
    ],
    total: null,
    dropped: 0,
  },
  credits_used: 5,
  cached: false,
  pagination: { next_cursor: null, has_more: false, page_size: 2 },
};

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

describe("SocialCrawl Story adapter", () => {
  it("normalizes the verified P0 video and image fields without exposing raw provider data", () => {
    const mapped = mapSocialCrawlStories(p0Fixture, "janhvikapoor");
    expect(mapped.response).toEqual({
      ok: true,
      status: "ACTIVE_STORIES",
      account: { username: "janhvikapoor" },
      stories: [
        {
          id: "4000496972519226039",
          mediaType: "video",
          mediaUrl: "https://scontent-ord5-1.cdninstagram.com/story.mp4?signature=test",
          thumbnailUrl: "https://scontent-ord5-1.cdninstagram.com/thumb.jpg?signature=test",
          durationSeconds: 8.5,
          publishedAt: "2026-10-04T12:20:21.000Z",
          caption: null,
          author: { username: "janhvikapoor", displayName: "Janhvi Kapoor", verified: true },
        },
        {
          id: "4000531432989628339",
          mediaType: "image",
          mediaUrl: "https://scontent-ord5-1.cdninstagram.com/story.jpg?signature=test",
          thumbnailUrl: null,
          durationSeconds: null,
          publishedAt: "2026-10-04T13:28:51.000Z",
          caption: "Public Story text",
          author: { username: "janhvikapoor", displayName: "Janhvi Kapoor", verified: true },
        },
      ],
    });
    expect(mapped.providerCreditsUsed).toBe(5);
    expect(mapped.diagnostics).toEqual({ dropped: 0, hasMore: false, total: null, pageSize: 2 });
  });

  it("drops unsupported media types and unsafe media URLs", () => {
    const payload = structuredClone(p0Fixture) as {
      success: boolean;
      data: { items: Array<Record<string, unknown>>; total: null; dropped: number };
      credits_used: number;
      cached: boolean;
      pagination: { next_cursor: null; has_more: boolean; page_size: number };
    };
    payload.data.items.push({
      post: {
        id: "unsupported",
        content: { text: null, media_urls: "https://example.com/audio.mp3", thumbnail_url: null, duration_seconds: null },
        author: { username: "janhvikapoor", display_name: "Janhvi Kapoor", verified: true },
        published_at: "2026-10-04T14:00:00.000Z",
        ext: { media_type: "audio", published_at_epoch: 1791122400, coauthors: [] },
      },
      computed: {},
    });
    payload.data.items.push({
      post: {
        id: "unsafe",
        content: { text: null, media_urls: "http://example.com/story.jpg", thumbnail_url: null, duration_seconds: null },
        author: { username: "janhvikapoor", display_name: "Janhvi Kapoor", verified: true },
        published_at: "2026-10-04T14:00:00.000Z",
        ext: { media_type: "image", published_at_epoch: 1791122400, coauthors: [] },
      },
      computed: {},
    });
    const mapped = mapSocialCrawlStories(payload, "janhvikapoor");
    expect(mapped.response.ok && mapped.response.stories).toHaveLength(2);
    expect(mapped.diagnostics.dropped).toBe(2);
  });

  it("maps a successful empty tray to NO_ACTIVE_STORIES", () => {
    const mapped = mapSocialCrawlStories({
      success: true,
      data: { items: [], total: 0, dropped: 0 },
      credits_used: 0,
      cached: false,
      pagination: { next_cursor: null, has_more: false, page_size: 0 },
    }, "instagram");
    expect(mapped.response).toEqual({
      ok: true,
      status: "NO_ACTIVE_STORIES",
      account: { username: "instagram" },
      stories: [],
    });
  });

  it("rejects malformed successful responses", () => {
    expect(mapSocialCrawlStories({ success: true, data: {} }, "broken").response)
      .toMatchObject({ ok: false, error: { code: "PROVIDER_ERROR" } });
  });

  it("uses one stories request with safe_url and never calls profile, highlights, or story/download", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({
      ...p0Fixture,
      pagination: { next_cursor: "future", has_more: true, page_size: 2 },
    }));
    const result = await fetchSocialCrawlStories("janhvikapoor", "lookup", { apiKey: "key", fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [URL, RequestInit];
    expect(url.pathname).toBe("/v1/instagram/stories");
    expect(url.searchParams.get("handle")).toBe("janhvikapoor");
    expect(url.searchParams.get("safe_url")).toBe("true");
    expect(url.pathname).not.toMatch(/profile|highlights|story\/download/);
    expect((init.headers as Record<string, string>)["Idempotency-Key"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(result.diagnostics.hasMore).toBe(true);
  });

  it("maps account-not-found responses and network failures", async () => {
    const missing = vi.fn().mockResolvedValue(json({ error: { type: "RESOURCE_NOT_FOUND" } }, 404));
    await expect(fetchSocialCrawlStories("missing", "lookup", { apiKey: "key", fetchImpl: missing }))
      .resolves.toMatchObject({ response: { ok: false, error: { code: "ACCOUNT_NOT_FOUND" } } });

    const offline = vi.fn().mockRejectedValue(new Error("offline"));
    await expect(fetchSocialCrawlStories("nasa", "lookup", { apiKey: "key", fetchImpl: offline }))
      .resolves.toMatchObject({ response: { ok: false, error: { code: "NETWORK_ERROR" } } });
  });

  it("normalizes private and timeout failures without guessing media", async () => {
    const privateFetch = vi.fn().mockResolvedValue(json({ error: { type: "ACCOUNT_PRIVATE" } }, 403));
    await expect(fetchSocialCrawlStories("private", "lookup", { apiKey: "key", fetchImpl: privateFetch }))
      .resolves.toMatchObject({ response: { ok: false, error: { code: "PRIVATE_OR_UNAVAILABLE" } } });

    const timeout = new Error("timeout");
    timeout.name = "AbortError";
    const timeoutFetch = vi.fn().mockRejectedValue(timeout);
    await expect(fetchSocialCrawlStories("nasa", "lookup", { apiKey: "key", fetchImpl: timeoutFetch }))
      .resolves.toMatchObject({ response: { ok: false, error: { code: "UPSTREAM_TIMEOUT" } } });
  });

  it("does not retry by default", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ error: { type: "SERVICE_UNAVAILABLE" } }, 503));
    await fetchSocialCrawlStories("nasa", "lookup", { apiKey: "key", fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
