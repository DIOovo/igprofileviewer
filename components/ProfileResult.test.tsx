// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import type { InstagramProfile } from "@/lib/types";
import ProfileResult from "./ProfileResult";

afterEach(cleanup);

describe("ProfileResult optional fields", () => {
  it("hides the recent-post grid below three verified posts", () => {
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
    render(createElement(ProfileResult, { profile }));
    expect(screen.queryByText("Recent Posts")).toBeNull();
    expect(screen.queryByRole("link", { name: /Instagram post/ })).toBeNull();
    expect(screen.getByText("Recent posts are not available for this profile right now.")).toBeTruthy();
    expect(screen.getByText(/Updated Sep 21, 2026/)).toBeTruthy();
    expect(screen.queryByText(/11:59|23:59/)).toBeNull();
  });

  it("shows the grid when at least three verified posts remain", () => {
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
    render(createElement(ProfileResult, { profile }));
    expect(screen.getByText("Recent Posts")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /Instagram post/ })).toHaveLength(3);
    expect(screen.getAllByRole("link", { name: /Instagram post/ }).map((link) => link.getAttribute("href"))).toEqual([
      "https://www.instagram.com/p/one/",
      "https://www.instagram.com/p/two/",
      "https://www.instagram.com/p/three/",
    ]);
  });

  it("removes account names and query parameters from outbound post links", () => {
    const profile: InstagramProfile = {
      username: "nasa", fullName: null, bio: null, avatarUrl: null,
      followers: null, following: null, posts: null, isVerified: null,
      recentPosts: ["one", "two", "three"].map((id) => ({
        id, thumbnailUrl: `https://example.com/${id}.jpg`,
        url: `https://www.instagram.com/nasa/p/${id}/?utm_source=profile`, isVideo: false,
      })),
      recentPostsStatus: "available", fetchedAt: "2026-09-21T00:00:00.000Z",
    };
    render(createElement(ProfileResult, { profile }));
    for (const link of screen.getAllByRole("link", { name: /Instagram post/ })) {
      expect(link.getAttribute("href")).toMatch(/^https:\/\/www\.instagram\.com\/p\/\w+\/$/);
    }
  });

  it("renders a minimal public profile without invented values", () => {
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

    render(createElement(ProfileResult, { profile }));
    expect(screen.getByText("@minimal")).toBeTruthy();
    expect(screen.getAllByText("—")).toHaveLength(3);
    expect(screen.queryByText("Verified")).toBeNull();
    expect(screen.getByLabelText("minimal avatar unavailable")).toBeTruthy();
    expect(screen.getByText("Recent posts are temporarily unavailable.")).toBeTruthy();
  });

  it("passes avatarUrl through to the avatar image", () => {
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

    render(createElement(ProfileResult, { profile }));
    expect((screen.getByAltText("visible avatar") as HTMLImageElement).src).toBe(
      profile.avatarUrl,
    );
  });
});
