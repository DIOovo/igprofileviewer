import { describe, expect, it } from "vitest";
import type { InstagramPost, ProfileResponse } from "../types";
import { filterRecentPostsForProfile, sanitizeProfileResponse } from "./ownership";

function post(id: string, authorUsername: string | null, url: string | null): InstagramPost {
  return { id, authorUsername, url, thumbnailUrl: `https://example.com/${id}.jpg`, isVideo: false };
}

describe("recent post ownership", () => {
  it("keeps only nasa posts from a mixed profile feed", () => {
    const posts = [
      post("nasa", "nasa", "https://www.instagram.com/p/nasa/"),
      post("ravens", "ravens", "https://www.instagram.com/ravens/p/ravens/"),
      post("astro", "astro_jessica", "https://www.instagram.com/astro_jessica/p/astro/"),
      post("admin", "nasaadmin", "https://www.instagram.com/nasaadmin/p/admin/"),
      post("steelers", "steelers", "https://www.instagram.com/steelers/p/steelers/"),
    ];
    expect(filterRecentPostsForProfile("@nasa", posts).map((item) => item.id)).toEqual(["nasa"]);
  });

  it("accepts a profile URL that identifies nasa and rejects another owner URL", () => {
    expect(filterRecentPostsForProfile("nasa", [
      post("ours", null, "https://www.instagram.com/nasa/p/ABC/"),
      post("theirs", null, "https://www.instagram.com/ravens/p/ABC/"),
    ]).map((item) => item.id)).toEqual(["ours"]);
  });

  it("requires structured owner for a standard Instagram post URL", () => {
    expect(filterRecentPostsForProfile("nasa", [
      post("owned", "Nasa", "https://www.instagram.com/p/ABC/"),
      post("unknown", null, "https://www.instagram.com/p/DEF/"),
    ]).map((item) => item.id)).toEqual(["owned"]);
  });

  it("rejects conflicting owner evidence even when one source matches", () => {
    expect(filterRecentPostsForProfile("nasa", [
      post("bad-url", "nasa", "https://www.instagram.com/ravens/p/ABC/"),
      post("bad-author", "ravens", "https://www.instagram.com/nasa/p/DEF/"),
      post("bad-host", "nasa", "https://attacker.example/p/GHI/"),
    ])).toEqual([]);
  });

  it("marks fewer than three verified posts as insufficient while keeping profile details", () => {
    const response: ProfileResponse = {
      ok: true,
      profile: {
        username: "nasa", fullName: "NASA", bio: null, avatarUrl: null,
        followers: 10, following: 2, posts: 100, isVerified: true,
        recentPosts: [
          post("owned", "nasa", "https://www.instagram.com/p/ABC/"),
          post("wrong", "ravens", "https://www.instagram.com/ravens/p/DEF/"),
        ],
        recentPostsStatus: "available",
        fetchedAt: "2026-09-21T00:00:00.000Z",
      },
    };
    expect(sanitizeProfileResponse("nasa", response)).toMatchObject({
      ok: true,
      profile: {
        username: "nasa",
        followers: 10,
        recentPosts: [{ id: "owned" }],
        recentPostsStatus: "insufficient",
      },
    });
  });
});
