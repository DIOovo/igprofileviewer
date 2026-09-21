import { describe, expect, it, vi } from "vitest";
import type { ProfileCache } from "./cache";
import type { ProfileResponse } from "../types";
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
    expect(results.every((result) => result.ok)).toBe(true);
    expect(aboutCalls).toBe(1);
    expect(postsCalls).toBe(1);
  });

  it("uses the username-only cache key with a rolling 24-hour TTL", async () => {
    const cache = new FakeCache();
    const fetchProfile = vi.fn().mockResolvedValue(profile);

    await getProfileWithCache("rolling.demo", { cache, fetchProfile });
    await getProfileWithCache("rolling.demo", { cache, fetchProfile });

    expect(fetchProfile).toHaveBeenCalledTimes(1);
    expect(cache.writes).toEqual([
      { key: "instagram-profile:rolling.demo", ttlSeconds: 86_400 },
    ]);
  });
});
