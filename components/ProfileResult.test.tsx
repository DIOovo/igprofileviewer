// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InstagramProfile } from "@/lib/types";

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

vi.mock("./ProfileStats", () => ({
  default: ({ profile }: { profile: InstagramProfile }) => {
    const stats = [
      { label: "Followers", value: profile.followers },
      { label: "Following", value: profile.following },
      { label: "Posts", value: profile.posts },
    ];
    return createElement(
      "div",
      { className: "grid grid-cols-3 divide-x divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/70" },
      stats.map((stat) =>
        createElement(
          "div",
          { key: stat.label, className: "px-3 py-3 text-center" },
          createElement(
            "div",
            {
              className: "text-xl font-bold text-slate-900",
              title: stat.value === null ? "Unavailable" : String(stat.value),
            },
            stat.value === null ? "—" : String(stat.value),
          ),
          createElement(
            "div",
            { className: "text-xs font-medium text-slate-500" },
            stat.label,
          ),
        ),
      ),
    );
  },
}));

vi.mock("./RecentPostsGrid", () => {
  function postHref(post: { id: string; url?: string }) {
    if (post.url) {
      try {
        const segments = new URL(post.url).pathname.split("/").filter(Boolean);
        const mediaPath = (s: string) => ["p", "reel", "tv"].includes(s);
        const media = segments.length === 3 && mediaPath(segments[1])
          ? segments.slice(1)
          : segments.length === 2 && mediaPath(segments[0])
            ? segments
            : null;
        if (media) {
          return `https://www.instagram.com/${media[0]}/${encodeURIComponent(media[1])}/`;
        }
      } catch { /* ignore */ }
    }
    return `https://www.instagram.com/p/${encodeURIComponent(post.id)}/`;
  }
  return {
    default: ({ posts, status, username }: { posts: any[]; status: string; username: string }) => {
      if (posts.length < 3) {
        return createElement(
          "p",
          { className: "rounded-xl border border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-500" },
          status === "unavailable"
            ? "Recent posts are temporarily unavailable."
            : "Recent posts are not available for this profile right now.",
        );
      }
      return createElement(
        "div",
        null,
        createElement("h3", { className: "mb-4 text-base font-semibold text-slate-900" }, "Recent Posts"),
        createElement(
          "div",
          { className: "grid grid-cols-2 gap-3 sm:grid-cols-3" },
          posts.map((post) =>
            createElement(
              "a",
              {
                key: post.id,
                href: postHref(post),
                target: "_blank",
                rel: "noopener noreferrer",
                "aria-label": `Instagram post ${post.id} by ${username}`,
              },
              createElement("img", {
                src: post.thumbnailUrl,
                alt: `Post by ${username}`,
                loading: "lazy",
              }),
            ),
          ),
        ),
      );
    },
  };
});

import ProfileResult from "./ProfileResult";

afterEach(cleanup);

describe("ProfileResult optional fields", () => {
  it("hides the recent-post grid below three verified posts", async () => {
    const profile: InstagramProfile = {
      username: "nasa", fullName: null, bio: null, avatarUrl: null,
      followers: null, following: null, posts: null, isVerified: null,
      recentPosts: [
        { id: "one", thumbnailUrl: "https://example.com/one.jpg", url: "https://www.instagram.com/nasa/p/one/", isVideo: false },
        { id: "two", thumbnailUrl: "https://example.com/two.jpg", url: "https://www.instagram.com/nasa/p/two/", isVideo: false },
      ],
      recentPostsStatus: "insufficient",
      fetchedAt: "2026-09-21T23:59:00.000Z",
    };
    const element = await ProfileResult({ profile });
    render(element as any);
    expect(screen.queryByText("Recent Posts")).toBeNull();
    expect(screen.queryByRole("link", { name: /Instagram post/ })).toBeNull();
    expect(screen.getByText("Recent posts are not available for this profile right now.")).toBeTruthy();
    expect(screen.getByText(/Updated Sep 21, 2026/)).toBeTruthy();
    expect(screen.queryByText(/11:59|23:59/)).toBeNull();
  });

  it("shows the grid when at least three verified posts remain", async () => {
    const profile: InstagramProfile = {
      username: "nasa", fullName: null, bio: null, avatarUrl: null,
      followers: null, following: null, posts: null, isVerified: null,
      recentPosts: ["one", "two", "three"].map((id) => ({
        id, thumbnailUrl: `https://example.com/${id}.jpg`,
        url: `https://www.instagram.com/nasa/p/${id}/`, isVideo: false,
      })),
      recentPostsStatus: "available",
      fetchedAt: "2026-09-21T00:00:00.000Z",
    };
    const element = await ProfileResult({ profile });
    render(element as any);
    expect(screen.getByText("Recent Posts")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /Instagram post/ })).toHaveLength(3);
    expect(screen.getAllByRole("link", { name: /Instagram post/ }).map((link) => link.getAttribute("href"))).toEqual([
      "https://www.instagram.com/p/one/",
      "https://www.instagram.com/p/two/",
      "https://www.instagram.com/p/three/",
    ]);
  });

  it("removes account names and query parameters from outbound post links", async () => {
    const profile: InstagramProfile = {
      username: "nasa", fullName: null, bio: null, avatarUrl: null,
      followers: null, following: null, posts: null, isVerified: null,
      recentPosts: ["one", "two", "three"].map((id) => ({
        id, thumbnailUrl: `https://example.com/${id}.jpg`,
        url: `https://www.instagram.com/nasa/p/${id}/?utm_source=profile`, isVideo: false,
      })),
      recentPostsStatus: "available", fetchedAt: "2026-09-21T00:00:00.000Z",
    };
    const element = await ProfileResult({ profile });
    render(element as any);
    for (const link of screen.getAllByRole("link", { name: /Instagram post/ })) {
      expect(link.getAttribute("href")).toMatch(/^https:\/\/www\.instagram\.com\/p\/\w+\/$/);
    }
  });

  it("renders a minimal public profile without invented values", async () => {
    const profile: InstagramProfile = {
      username: "minimal",
      fullName: null,
      bio: null,
      avatarUrl: null,
      followers: null,
      following: null,
      posts: null,
      isVerified: null,
      recentPosts: [],
      recentPostsStatus: "unavailable",
      fetchedAt: "2026-09-21T00:00:00.000Z",
    };

    const element = await ProfileResult({ profile });
    render(element as any);
    expect(screen.getByText("@minimal")).toBeTruthy();
    expect(screen.getAllByText("—")).toHaveLength(3);
    expect(screen.queryByText("Verified")).toBeNull();
    expect(screen.getByLabelText("minimal avatar unavailable")).toBeTruthy();
    expect(screen.getByText("Recent posts are temporarily unavailable.")).toBeTruthy();
  });

  it("passes avatarUrl through to the avatar image", async () => {
    const profile: InstagramProfile = {
      username: "visible",
      fullName: null,
      bio: null,
      avatarUrl: "https://example.com/visible.jpg",
      followers: null,
      following: null,
      posts: null,
      isVerified: null,
      recentPosts: [],
      recentPostsStatus: "empty",
      fetchedAt: "2026-09-21T00:00:00.000Z",
    };

    const element = await ProfileResult({ profile });
    render(element as any);
    expect((screen.getByAltText("visible avatar") as HTMLImageElement).src).toBe(
      profile.avatarUrl,
    );
  });
});
