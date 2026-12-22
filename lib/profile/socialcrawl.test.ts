import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchSocialCrawlProfile,
  mapAboutResponse,
  mapPostsResponse,
  mergeProfileResponse,
} from "./socialcrawl";

const lookupId = "lookup-test-id";
const fetchedAt = "2026-09-21T00:00:00.000Z";
const aboutPayload = {
  success: true,
  data: {
    author: {
      username: "nasa",
      display_name: "NASA",
      bio: "Space",
      avatar_url: "https://example.com/avatar.jpg",
      followers: 100,
      following: 2,
      posts_count: 30,
      verified: true,
      private: false,
    },
  },
};
const postsPayload = {
  success: true,
  data: {
    items: [
      {
        post: {
          id: "ABC123",
          url: "https://www.instagram.com/p/ABC123/",
          author: { username: "nasa" },
          content: { thumbnail_url: "https://example.com/post.jpg" },
          ext: { media_type: "image" },
        },
      },
    ],
  },
};

function jsonResponse(
  payload: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function endpoint(input: RequestInfo | URL): "about" | "posts" {
  return new URL(input.toString()).pathname.endsWith("/about")
    ? "about"
    : "posts";
}

afterEach(() => vi.restoreAllMocks());

describe("preferred Profile metadata", () => {
  it("keeps SocialCrawl posts and their credit receipt after alternate metadata succeeds", async () => {
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL) => jsonResponse({ ...postsPayload, credits_used: 1 }));
    const result = await fetchSocialCrawlProfile("nasa", lookupId, {
      apiKey: "test-key",
      fetchImpl,
      fetchPreferredAbout: async () => mapAboutResponse(aboutPayload),
    });

    expect(result.response).toMatchObject({ ok: true, profile: { recentPosts: [{ id: "ABC123" }] } });
    expect(result.providerCreditsUsed).toBe(1);
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(endpoint(fetchImpl.mock.calls[0][0])).toBe("posts");
  });

  it("falls back to SocialCrawl metadata when the alternate is unavailable", async () => {
    const fetchImpl = vi.fn(async (url: RequestInfo | URL) => jsonResponse(
      endpoint(url) === "about" ? aboutPayload : postsPayload,
    ));
    await expect(fetchSocialCrawlProfile("nasa", lookupId, {
      apiKey: "test-key",
      fetchImpl,
      fetchPreferredAbout: async () => null,
    })).resolves.toMatchObject({ response: { ok: true } });
    expect(fetchImpl.mock.calls.map(([url]) => endpoint(url))).toEqual(["about", "posts"]);
  });

  it("stops before querying posts when the alternate confirms a private account", async () => {
    const fetchImpl = vi.fn();
    await expect(fetchSocialCrawlProfile("nasa", lookupId, {
      apiKey: "test-key",
      fetchImpl,
      fetchPreferredAbout: async () => ({ ok: false, error: { code: "PRIVATE", message: "Private account" } }),
    })).resolves.toMatchObject({ response: { ok: false, error: { code: "PRIVATE" } } });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("SocialCrawl adapters", () => {
  it("merges About and Posts and preserves provider field meanings", () => {
    expect(
      mergeProfileResponse(
        mapAboutResponse(aboutPayload),
        mapPostsResponse(postsPayload),
        fetchedAt,
      ),
    ).toEqual({
      ok: true,
      profile: {
        username: "nasa",
        fullName: "NASA",
        bio: "Space",
        avatarUrl: "https://example.com/avatar.jpg",
        followers: 100,
        following: 2,
        posts: 30,
        isVerified: true,
        recentPosts: [
          {
            id: "ABC123",
            thumbnailUrl: "https://example.com/post.jpg",
            isVideo: false,
            url: "https://www.instagram.com/p/ABC123/",
            authorUsername: "nasa",
          },
        ],
        recentPostsStatus: "available",
        fetchedAt,
      },
    });
  });

  it("accepts absent optional About fields as null", () => {
    expect(
      mapAboutResponse({
        success: true,
        data: { author: { username: "minimal" } },
      }),
    ).toEqual({
      ok: true,
      profile: {
        username: "minimal",
        fullName: null,
        bio: null,
        avatarUrl: null,
        followers: null,
        following: null,
        posts: null,
        isVerified: null,
      },
    });
  });

  it("requires About username", () => {
    expect(mapAboutResponse({ success: true, data: { author: {} } })).toMatchObject({
      ok: false,
      error: { code: "UPSTREAM_ERROR" },
    });
  });

  it("distinguishes empty posts and unusable post rows", () => {
    expect(mapPostsResponse({ success: true, data: { items: [] } })).toEqual({
      ok: true,
      posts: [],
      status: "empty",
    });
    expect(
      mapPostsResponse({ success: true, data: { items: [{ post: {} }] } }),
    ).toEqual({ ok: true, posts: [], status: "unavailable" });
    expect(mapPostsResponse({ success: true, data: {} })).toMatchObject({
      ok: false,
      error: { code: "UPSTREAM_ERROR" },
    });
  });

  it("keeps About data when Posts fails", () => {
    expect(
      mergeProfileResponse(
        mapAboutResponse(aboutPayload),
        { ok: false, error: { code: "UPSTREAM_TIMEOUT", message: "timeout" } },
        fetchedAt,
      ),
    ).toMatchObject({
      ok: true,
      profile: { recentPosts: [], recentPostsStatus: "unavailable", fetchedAt },
    });
  });
});

describe("SocialCrawl request strategy", () => {
  it("keeps only posts authored by the queried account from the documented profile/posts rows", async () => {
    const mixedPosts = {
      success: true,
      data: {
        items: [
          { post: { id: "ours", url: "https://www.instagram.com/p/ours/", author: { username: "Nasa" }, content: { thumbnail_url: "https://example.com/ours.jpg" } } },
          { post: { id: "collab", url: "https://www.instagram.com/ravens/p/collab/", author: { username: "ravens" }, ext: { coauthors: [{ username: "nasa" }] }, content: { thumbnail_url: "https://example.com/collab.jpg" } } },
          { post: { id: "unknown", url: "https://www.instagram.com/p/unknown/", content: { thumbnail_url: "https://example.com/unknown.jpg" } } },
        ],
      },
    };
    const fetchImpl = vi.fn((input: RequestInfo | URL) => Promise.resolve(
      jsonResponse(endpoint(input) === "about" ? aboutPayload : mixedPosts),
    ));

    const result = await fetchSocialCrawlProfile("nasa", lookupId, { apiKey: "key", fetchImpl });

    expect(result).toMatchObject({
      response: {
        ok: true,
        profile: { recentPosts: [{ id: "ours", authorUsername: "nasa" }], recentPostsStatus: "insufficient" },
      },
    });
  });

  it("calls About then Posts, with distinct endpoint idempotency keys", async () => {
    const calls: Array<{ endpoint: string; key: string }> = [];
    const fetchImpl = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const name = endpoint(input);
      calls.push({
        endpoint: name,
        key: new Headers(init?.headers).get("Idempotency-Key") ?? "",
      });
      return Promise.resolve(
        jsonResponse(name === "about" ? aboutPayload : postsPayload),
      );
    });

    await expect(
      fetchSocialCrawlProfile("nasa", lookupId, { apiKey: "key", fetchImpl }),
    ).resolves.toMatchObject({ response: { ok: true } });
    expect(calls.map((call) => call.endpoint)).toEqual(["about", "posts"]);
    expect(calls[0].key).toMatch(/^[0-9a-f-]{36}$/);
    expect(calls[1].key).toMatch(/^[0-9a-f-]{36}$/);
    expect(calls[0].key).not.toBe(calls[1].key);
  });

  it.each([
    [
      "private",
      jsonResponse({
        success: true,
        data: { author: { username: "private", private: true } },
      }),
      "PRIVATE",
    ],
    [
      "missing",
      jsonResponse({ success: false, error: { type: "NOT_FOUND" } }, 404),
      "NOT_FOUND",
    ],
  ])("avoids Posts when About establishes %s", async (_name, response, code) => {
    const fetchImpl = vi.fn().mockResolvedValue(response);
    await expect(
      fetchSocialCrawlProfile("target", lookupId, {
        apiKey: "key",
        fetchImpl,
        maxRetries: 0,
      }),
    ).resolves.toMatchObject({ response: { ok: false, error: { code } } });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("returns profile data with unavailable posts when Posts times out", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchImpl = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (endpoint(input) === "about") return Promise.resolve(jsonResponse(aboutPayload));
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError")),
        );
      });
    });
    await expect(
      fetchSocialCrawlProfile("nasa", lookupId, {
        apiKey: "key",
        fetchImpl,
        timeoutMs: 5,
        maxRetries: 0,
      }),
    ).resolves.toMatchObject({
      response: {
        ok: true,
        profile: { recentPosts: [], recentPostsStatus: "unavailable" },
      },
    });
  });

  it("fails the lookup when About times out", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchImpl = vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError")),
        );
      }),
    );
    await expect(
      fetchSocialCrawlProfile("nasa", lookupId, {
        apiKey: "key",
        fetchImpl,
        timeoutMs: 5,
        maxRetries: 0,
      }),
    ).resolves.toMatchObject({ response: { ok: false, error: { code: "UPSTREAM_TIMEOUT" } } });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("reuses one endpoint key for a bounded retry and honors Retry-After", async () => {
    const sleeps: number[] = [];
    const keys: string[] = [];
    let aboutAttempt = 0;
    const fetchImpl = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      keys.push(new Headers(init?.headers).get("Idempotency-Key") ?? "");
      const name = endpoint(input);
      if (name === "about" && aboutAttempt++ === 0) {
        return Promise.resolve(jsonResponse({}, 429, { "Retry-After": "1" }));
      }
      return Promise.resolve(
        jsonResponse(name === "about" ? aboutPayload : { success: true, data: { items: [] } }),
      );
    });
    await fetchSocialCrawlProfile("nasa", lookupId, {
      apiKey: "key",
      fetchImpl,
      sleep: async (milliseconds) => void sleeps.push(milliseconds),
      random: () => 0,
    });
    expect(sleeps).toEqual([1_000]);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it.each([
    [402, "INSUFFICIENT_CREDITS"],
    [500, "UPSTREAM_UNAVAILABLE"],
    [401, "CONFIGURATION_ERROR"],
    [404, "UPSTREAM_ERROR"],
  ])("maps HTTP %i to %s", async (status, code) => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}, status));
    await expect(
      fetchSocialCrawlProfile("nasa", lookupId, {
        apiKey: "key",
        fetchImpl,
        maxRetries: 0,
      }),
    ).resolves.toMatchObject({ response: { ok: false, error: { code } } });
  });

  it("does not call a provider 5xx account-not-found", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({ success: false, error: { type: "NOT_FOUND" } }, 503),
    );
    await expect(
      fetchSocialCrawlProfile("nasa", lookupId, {
        apiKey: "key",
        fetchImpl,
        maxRetries: 0,
      }),
    ).resolves.toMatchObject({
      response: {
        ok: false,
        error: { code: "UPSTREAM_UNAVAILABLE" },
      },
    });
  });

  it.each(["INVALID_AUTH", "INSUFFICIENT_CREDITS", "IDEMPOTENCY_MISMATCH"])(
    "does not retry terminal %s even when the HTTP status is transient",
    async (type) => {
      const fetchImpl = vi.fn().mockResolvedValue(
        jsonResponse({ success: false, error: { type } }, 503),
      );
      await fetchSocialCrawlProfile("nasa", lookupId, {
        apiKey: "key",
        fetchImpl,
      });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    },
  );

  it("maps network failure without exposing its message", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchImpl = vi.fn().mockRejectedValue(new Error("secret upstream detail"));
    await expect(
      fetchSocialCrawlProfile("nasa", lookupId, {
        apiKey: "key",
        fetchImpl,
        maxRetries: 0,
      }),
    ).resolves.toEqual({
      response: {
        ok: false,
        error: { code: "NETWORK_ERROR", message: "SocialCrawl about request failed." },
        creditsUsed: null,
      },
      providerCreditsUsed: null,
    });
  });
});
