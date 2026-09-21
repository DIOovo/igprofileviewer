// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import type { InstagramProfile } from "@/lib/types";
import ProfileResult from "./ProfileResult";

describe("ProfileResult optional fields", () => {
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
