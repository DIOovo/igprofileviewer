import { describe, expect, it, vi } from "vitest";
import type { ProfileCache } from "./cache";
import type { InstagramProfile, ProfileResponse } from "../types";
import {
  getProfileWithCache,
  getProfileWithDistributedCache,
} from "./service";
import { fetchSocialCrawlProfile } from "./socialcrawl";

class FakeCache implements ProfileCache {
  values = new Map<string, ProfileResponse>();
  locks = new Map<string, string>();
  writes: Array<{ key: string; ttlSeconds: number }> = [];

  async get(key: string) {
    return this.values.get(key) ?? null;
  }

  async set(key: string, value: ProfileResponse, ttlSeconds: number) {
    this.values.set(key, value);
    this.writes.push({ key, ttlSeconds });
  }

  async acquireLock(key: string, token: string) {
    if (this.locks.has(key)) return false;
    this.locks.set(key, token);
    return true;
  }

  async releaseLock(key: string, token: string) {
    if (this.locks.get(key) === token) this.locks.delete(key);
  }

  async increment() {
    return 1;
  }
}

const profile: ProfileResponse = {
  ok: true,
  profile: {
    username: "public.demo",
    fullName: "Public Demo",
    bio: "Public bio",
    avatarUrl: "https://example.com/avatar.jpg",
    followers: 100,
    following: 20,
    posts: 3,
    isVerified: true,
    recentPosts: [],
    recentPostsStatus: "empty",
    fetchedAt: "2026-09-21T00:00:00.000Z",
  },
};

const aboutPayload = {
  success: true,
  data: {
    author: {
      username: "public.demo",
      display_name: "Public Demo",
      bio: "Public bio",
      avatar_url: "https://example.com/avatar.jpg",
      followers: 100,
      following: 20,
      posts_count: 3,
      verified: false,
      private: false,
    },
  },
};

const postsPayload = { success: true, data: { items: [] } };

function jsonResponse(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("rolling profile cache", () => {
  it("sanitizes contaminated cached posts without rewriting or extending the cache", async () => {
    const cache = new FakeCache();
    if (!profile.ok) throw new Error("Expected profile fixture");
    cache.values.set("instagram-profile:nasa", {
      ok: true,
      profile: {
        ...profile.profile,
        username: "nasa",
        recentPostsStatus: "available",
        recentPosts: [
          { id: "owned", url: "https://www.instagram.com/nasa/p/owned/", thumbnailUrl: "https://example.com/owned.jpg", isVideo: false },
          { id: "wrong", url: "https://www.instagram.com/ravens/p/wrong/", thumbnailUrl: "https://example.com/wrong.jpg", isVideo: false },
          { id: "unknown", url: "https://www.instagram.com/p/unknown/", thumbnailUrl: "https://example.com/unknown.jpg", isVideo: false },
        ],
      },
    });
    const fetchProfile = vi.fn();

    const result = await getProfileWithCache("nasa", { cache, fetchProfile });

    expect(result.response).toMatchObject({
      ok: true,
      profile: { recentPosts: [{ id: "owned" }], recentPostsStatus: "insufficient" },
    });
    expect(fetchProfile).not.toHaveBeenCalled();
    expect(cache.writes).toEqual([]);
  });

  it("filters fresh mixed posts before writing the shared Redis cache", async () => {
    const cache = new FakeCache();
    if (!profile.ok) throw new Error("Expected profile fixture");
    const fetchProfile = vi.fn().mockResolvedValue({
      response: {
        ok: true,
        profile: {
          ...profile.profile,
          username: "nasa",
          recentPostsStatus: "available",
          recentPosts: [
            { id: "one", authorUsername: "nasa", url: "https://www.instagram.com/p/one/", thumbnailUrl: "https://example.com/one.jpg", isVideo: false },
            { id: "two", authorUsername: "nasa", url: "https://www.instagram.com/p/two/", thumbnailUrl: "https://example.com/two.jpg", isVideo: false },
            { id: "three", authorUsername: "nasa", url: "https://www.instagram.com/p/three/", thumbnailUrl: "https://example.com/three.jpg", isVideo: false },
            { id: "wrong", authorUsername: "steelers", url: "https://www.instagram.com/steelers/p/wrong/", thumbnailUrl: "https://example.com/wrong.jpg", isVideo: false },
          ],
        },
      },
      providerCreditsUsed: 0,
    });

    const result = await getProfileWithCache("nasa", { cache, fetchProfile });

    expect(result.response.ok && result.response.profile.recentPosts.map((post) => post.id)).toEqual(["one", "two", "three"]);
    const stored = cache.values.get("instagram-profile:nasa");
    expect(stored?.ok && stored.profile.recentPosts.map((post) => post.id)).toEqual(["one", "two", "three"]);
    expect(cache.writes).toEqual([{ key: "instagram-profile:nasa", ttlSeconds: 86_400 }]);
  });

  it("keeps about and posts at one call each for repeated lookups", async () => {
    const cache = new FakeCache();
    let aboutCalls = 0;
    let postsCalls = 0;
    const fetchImpl = vi.fn((input: RequestInfo | URL) => {
      const path = new URL(input.toString()).pathname;
      if (path.endsWith("/about")) {
        aboutCalls += 1;
        return Promise.resolve(jsonResponse(aboutPayload));
      }
      postsCalls += 1;
      return Promise.resolve(jsonResponse(postsPayload));
    });
    const fetchProfile = (username: string, generation: string) =>
      fetchSocialCrawlProfile(username, generation, {
        apiKey: "test-key",
        fetchImpl,
      });

    await getProfileWithCache("public.demo", { cache, fetchProfile });
    await getProfileWithCache("public.demo", { cache, fetchProfile });

    expect(aboutCalls).toBe(1);
    expect(postsCalls).toBe(1);
    expect(cache.writes).toEqual([
      { key: "instagram-profile:public.demo", ttlSeconds: 86_400 },
    ]);
  });

  it("deduplicates ten concurrent cold-cache lookups across the lock layer", async () => {
    const cache = new FakeCache();
    let aboutCalls = 0;
    let postsCalls = 0;
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(input.toString()).pathname;
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (path.endsWith("/about")) {
        aboutCalls += 1;
        return jsonResponse(aboutPayload);
      }
      postsCalls += 1;
      return jsonResponse(postsPayload);
    });
    const fetchProfile = (username: string, generation: string) =>
      fetchSocialCrawlProfile(username, generation, {
        apiKey: "test-key",
        fetchImpl,
      });

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        getProfileWithDistributedCache("concurrent.demo", {
          cache,
          fetchProfile,
          sleep: (milliseconds) =>
            new Promise((resolve) => setTimeout(resolve, milliseconds / 100)),
        }),
      ),
    );

    expect(results).toHaveLength(10);
    expect(results.every((result) => result.response.ok)).toBe(true);
    expect(aboutCalls).toBe(1);
    expect(postsCalls).toBe(1);
  });

  it("uses the username-only cache key with a rolling 24-hour TTL", async () => {
    const cache = new FakeCache();
    const fetchProfile = vi.fn().mockResolvedValue({ response: profile, providerCreditsUsed: 0 });

    await getProfileWithCache("rolling.demo", { cache, fetchProfile });
    await getProfileWithCache("rolling.demo", { cache, fetchProfile });

    expect(fetchProfile).toHaveBeenCalledTimes(1);
    expect(cache.writes).toEqual([
      { key: "instagram-profile:rolling.demo", ttlSeconds: 86_400 },
    ]);
  });

  it("retries only Posts after a partial failure while reusing cached About", async () => {
    const cache = new FakeCache();
    let aboutCalls = 0;
    let postsCalls = 0;
    const fetchImpl = vi.fn((input: RequestInfo | URL) => {
      const path = new URL(input.toString()).pathname;
      if (path.endsWith("/about")) {
        aboutCalls += 1;
        return Promise.resolve(jsonResponse(aboutPayload));
      }
      postsCalls += 1;
      return Promise.resolve(
        postsCalls === 1
          ? new Response(JSON.stringify({ success: false }), { status: 503 })
          : jsonResponse(postsPayload),
      );
    });
    const fetchProfile = (
      username: string,
      generation: string,
      cachedAbout?: InstagramProfile,
    ) =>
      fetchSocialCrawlProfile(
        username,
        generation,
        { apiKey: "test-key", fetchImpl, maxRetries: 0 },
        cachedAbout,
      );

    const partial = await getProfileWithCache("public.demo", {
      cache,
      fetchProfile,
    });
    expect(partial.response).toMatchObject({
      ok: true,
      profile: { recentPostsStatus: "unavailable" },
    });
    expect(cache.values.has("instagram-profile:public.demo")).toBe(false);
    expect(cache.writes).toEqual([
      { key: "instagram-profile-about:public.demo", ttlSeconds: 86_400 },
    ]);

    const recovered = await getProfileWithCache("public.demo", {
      cache,
      fetchProfile,
    });
    expect(recovered.response).toMatchObject({
      ok: true,
      profile: { recentPostsStatus: "insufficient" },
    });
    expect(aboutCalls).toBe(1);
    expect(postsCalls).toBe(2);
    expect(cache.writes.at(-1)).toEqual({
      key: "instagram-profile:public.demo",
      ttlSeconds: 86_400,
    });

    await getProfileWithCache("public.demo", { cache, fetchProfile });
    expect(aboutCalls).toBe(1);
    expect(postsCalls).toBe(2);
  });

  it("does not extend About freshness when Posts recovers later", async () => {
    const cache = new FakeCache();
    const fetchedAt = new Date(Date.now() - 3_600_000).toISOString();
    if (!profile.ok) throw new Error("Expected profile fixture");
    const aboutOnly: ProfileResponse = {
      ok: true,
      profile: {
        ...profile.profile,
        fetchedAt,
        recentPostsStatus: "unavailable",
      },
    };
    cache.values.set("instagram-profile-about:public.demo", aboutOnly);
    const fetchProfile = vi.fn().mockResolvedValue({
      response: {
        ...aboutOnly,
        profile: { ...aboutOnly.profile, recentPostsStatus: "empty" },
      },
      providerCreditsUsed: 0,
    });

    await getProfileWithCache("public.demo", { cache, fetchProfile });
    expect(fetchProfile).toHaveBeenCalledWith(
      "public.demo",
      expect.any(String),
      aboutOnly.profile,
    );
    expect(cache.writes[0].key).toBe("instagram-profile:public.demo");
    expect(cache.writes[0].ttlSeconds).toBeGreaterThanOrEqual(82_790);
    expect(cache.writes[0].ttlSeconds).toBeLessThanOrEqual(82_800);
  });
});
