// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileCache } from "@/lib/profile/cache";
import type { ProfileResponse, InstagramProfile } from "@/lib/types";

const mocks = vi.hoisted(() => ({
  createCache: vi.fn(),
  provider: vi.fn(),
}));

vi.mock("@/lib/profile/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/profile/cache")>()),
  createProfileCacheFromEnv: mocks.createCache,
}));
vi.mock("@/lib/profile/socialcrawl", () => ({
  fetchSocialCrawlProfile: mocks.provider,
}));

vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    useTranslations: (ns: string) => getT(ns),
    useLocale: () => "en",
  };
});

vi.mock("next-intl/server", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    getTranslations: (ns: string) => Promise.resolve(getT(ns)),
    getLocale: () => Promise.resolve("en"),
  };
});

vi.mock("./ProfileResult", () => ({
  default: ({ profile }: { profile: InstagramProfile }) => {
    const updatedLabel = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(profile.fetchedAt));
    return createElement(
      "div",
      { "data-testid": "profile-result" },
      profile.avatarUrl
        ? createElement("img", { src: profile.avatarUrl, alt: `${profile.username} avatar` })
        : createElement("div", { "aria-label": `${profile.username} avatar unavailable` }),
      createElement("h3", null, `@${profile.username}`),
      profile.fullName ? createElement("p", null, profile.fullName) : null,
      profile.bio ? createElement("p", null, profile.bio) : null,
      createElement("div", null,
        ["followers", "following", "posts"].map((key) => {
          const value = (profile as any)[key];
          return createElement("span", { key }, value === null ? "—" : String(value));
        }),
      ),
      createElement("p", null, `Latest available public profile data · Updated ${updatedLabel}`),
      profile.isVerified ? createElement("span", null, "Verified") : null,
      createElement("div", null,
        profile.recentPosts.length >= 3
          ? createElement("div", null,
              createElement("h3", null, "Recent Posts"),
              profile.recentPosts.map((post) =>
                createElement("a", { key: post.id, href: post.url, "aria-label": `Instagram post ${post.id} by ${profile.username}` },
                  createElement("img", { src: post.thumbnailUrl, alt: `Post by ${profile.username}` }),
                ),
              ),
            )
          : createElement("p", null,
              profile.recentPostsStatus === "unavailable"
                ? "Recent posts are temporarily unavailable."
                : "Recent posts are not available for this profile right now.",
            ),
      ),
    );
  },
}));

import ProfileExample from "./ProfileExample";
import { getProfileWithCache } from "@/lib/profile/service";

const profile: Extract<ProfileResponse, { ok: true }> = {
  ok: true,
  profile: {
    username: "nasa",
    fullName: "Provider supplied name",
    bio: "Provider supplied bio",
    avatarUrl: null,
    followers: 123,
    following: 4,
    posts: 5,
    isVerified: true,
    recentPosts: [],
    recentPostsStatus: "unavailable",
    fetchedAt: "2026-09-21T00:00:00.000Z",
  },
};

function fakeCache() {
  const values = new Map<string, ProfileResponse>();
  const locks = new Map<string, string>();
  const cache: ProfileCache = {
    get: vi.fn(async (key) => values.get(key) ?? null),
    set: vi.fn(async (key, value) => { values.set(key, value); }),
    acquireLock: vi.fn(async (key, token) => {
      if (locks.has(key)) return false;
      locks.set(key, token);
      return true;
    }),
    releaseLock: vi.fn(async (key, token) => {
      if (locks.get(key) === token) locks.delete(key);
    }),
    increment: vi.fn(async () => 1),
  };
  return { cache, values };
}

beforeEach(() => {
  mocks.createCache.mockReset();
  mocks.provider.mockReset();
  mocks.provider.mockResolvedValue({
    response: {
      ...profile,
      profile: { ...profile.profile, recentPostsStatus: "empty" },
    },
    providerCreditsUsed: 0,
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ProfileExample", () => {
  it("fetches the fixed nasa handle through the shared service and cache", async () => {
    const { cache, values } = fakeCache();
    mocks.createCache.mockReturnValue(cache);
    const network = vi.fn();
    vi.stubGlobal("fetch", network);

    render(await ProfileExample());

    expect(mocks.provider).toHaveBeenCalledOnce();
    expect(mocks.provider).toHaveBeenCalledWith(
      "nasa",
      expect.any(String),
      {},
      undefined,
    );
    expect(values.has("instagram-profile:nasa")).toBe(true);
    expect(screen.getByText("Provider supplied bio")).toBeTruthy();
    const caption = screen.getByText("Example output for a public profile.");
    expect(caption.compareDocumentPosition(screen.getByTestId("profile-result")) & Node.DOCUMENT_POSITION_FOLLOWING)
      .toBeTruthy();
    expect(network).not.toHaveBeenCalled();
  });

  it("serves a warm example and a normal nasa lookup from the same cache", async () => {
    const { cache } = fakeCache();
    mocks.createCache.mockReturnValue(cache);

    render(await ProfileExample());
    const normalLookup = await getProfileWithCache("nasa", {
      cache,
      fetchProfile: mocks.provider,
    });

    expect(normalLookup).toMatchObject({ response: { ok: true, profile: { username: "nasa" } } });
    expect(mocks.provider).toHaveBeenCalledOnce();
    expect(cache.set).toHaveBeenCalledWith(
      "instagram-profile:nasa",
      expect.objectContaining({ ok: true }),
      86_400,
    );
    expect(cache.set).toHaveBeenCalledTimes(1);
  });

  it("reuses a nasa profile cached by a normal lookup without calling the provider or extending TTL", async () => {
    const { cache, values } = fakeCache();
    mocks.createCache.mockReturnValue(cache);
    values.set("instagram-profile:nasa", {
      ok: true,
      profile: { ...profile.profile, recentPostsStatus: "empty" },
    });

    render(await ProfileExample());

    expect(screen.getByText("Provider supplied bio")).toBeTruthy();
    expect(mocks.provider).not.toHaveBeenCalled();
    expect(cache.set).not.toHaveBeenCalled();
  });

  it("does not expose wrong-author posts from an existing nasa cache entry", async () => {
    const { cache, values } = fakeCache();
    mocks.createCache.mockReturnValue(cache);
    values.set("instagram-profile:nasa", {
      ok: true,
      profile: {
        ...profile.profile,
        recentPostsStatus: "available",
        recentPosts: [
          { id: "nasa", url: "https://www.instagram.com/nasa/p/nasa/", thumbnailUrl: "https://example.com/nasa.jpg", isVideo: false },
          { id: "ravens", url: "https://www.instagram.com/ravens/p/ravens/", thumbnailUrl: "https://example.com/ravens.jpg", isVideo: false },
          { id: "unknown", url: "https://www.instagram.com/p/unknown/", thumbnailUrl: "https://example.com/unknown.jpg", isVideo: false },
        ],
      },
    });

    render(await ProfileExample());

    expect(screen.getByText("@nasa")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Instagram post/ })).toBeNull();
    expect(screen.getByText("Recent posts are not available for this profile right now.")).toBeTruthy();
    expect(mocks.provider).not.toHaveBeenCalled();
  });

  it.each(["UPSTREAM_TIMEOUT", "UPSTREAM_UNAVAILABLE", "NOT_FOUND", "PRIVATE"] as const)(
    "keeps the example section usable when the provider returns %s",
    async (code) => {
      mocks.createCache.mockReturnValue(fakeCache().cache);
      mocks.provider.mockResolvedValue({ response: { ok: false, error: { code, message: "Provider failure" } }, providerCreditsUsed: 0 });

      render(await ProfileExample());

      expect(screen.getByText("Example temporarily unavailable.")).toBeTruthy();
      expect(screen.queryByText("Provider failure")).toBeNull();
    },
  );

  it("handles Redis failure without throwing", async () => {
    const { cache } = fakeCache();
    cache.get = vi.fn(async () => { throw new Error("Redis unavailable"); });
    mocks.createCache.mockReturnValue(cache);
    render(await ProfileExample());
    expect(screen.getByText("Example temporarily unavailable.")).toBeTruthy();
  });

  it("uses existing optional-field, avatar fallback, and posts-unavailable rendering", async () => {
    const { cache } = fakeCache();
    mocks.createCache.mockReturnValue(cache);
    mocks.provider.mockResolvedValue({
      response: {
        ok: true,
        profile: {
          ...profile.profile,
          fullName: null,
          bio: null,
          followers: null,
          recentPostsStatus: "unavailable",
        },
      },
      providerCreditsUsed: 0,
    });

    render(await ProfileExample());

    expect(screen.getByLabelText("nasa avatar unavailable")).toBeTruthy();
    expect(screen.getByText("Recent posts are temporarily unavailable.")).toBeTruthy();
    expect(screen.queryByText("Provider supplied name")).toBeNull();
    expect(screen.queryByText("Provider supplied bio")).toBeNull();
  });
});
