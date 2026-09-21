import type { ProfileResponse } from "./types";

/**
 * Isolated mock data used only for UI development before the real
 * SocialCrawl integration lands. Delete this file once /api/profile
 * is wired to the real upstream.
 *
 * Demo handles (development only):
 *  - public.demo   -> verified public profile with recent posts
 *  - travel.tales  -> unverified public profile
 *  - empty.profile -> public profile with zero posts (empty state)
 *  - private.demo  -> private account (PRIVATE error)
 *  - anything else -> NOT_FOUND error
 */

function img(seed: string, w = 600, h = 600): string {
  return `https://picsum.photos/seed/${seed}/${w}/${h}`;
}

function posts(seed: string, count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `${seed}-${i + 1}`,
    thumbnailUrl: img(`${seed}-post-${i + 1}`),
    isVideo: i % 3 === 0,
    url: null,
  }));
}

const MOCK: Record<string, ProfileResponse> = {
  "public.demo": {
    ok: true,
    profile: {
      username: "public.demo",
      fullName: "Public Demo Studio",
      bio: "A demo public profile for testing ScanInsta. No login needed.",
      avatarUrl: img("public-demo-avatar", 320, 320),
      followers: 128_400,
      following: 356,
      posts: 412,
      isVerified: true,
      recentPosts: posts("public-demo", 9),
      recentPostsStatus: "available",
      fetchedAt: "2026-09-21T00:00:00.000Z",
    },
  },
  "travel.tales": {
    ok: true,
    profile: {
      username: "travel.tales",
      fullName: "Travel Tales",
      bio: "Sharing travel stories from around the world.",
      avatarUrl: img("travel-tales-avatar", 320, 320),
      followers: 18_950,
      following: 240,
      posts: 187,
      isVerified: false,
      recentPosts: posts("travel-tales", 6),
      recentPostsStatus: "available",
      fetchedAt: "2026-09-21T00:00:00.000Z",
    },
  },
  "empty.profile": {
    ok: true,
    profile: {
      username: "empty.profile",
      fullName: "Fresh Account",
      bio: "",
      avatarUrl: img("empty-profile-avatar", 320, 320),
      followers: 0,
      following: 0,
      posts: 0,
      isVerified: false,
      recentPosts: [],
      recentPostsStatus: "empty",
      fetchedAt: "2026-09-21T00:00:00.000Z",
    },
  },
  "private.demo": {
    ok: false,
    error: {
      code: "PRIVATE",
      message: "This account is private.",
    },
  },
};

export function getMockProfile(username: string): ProfileResponse {
  const key = username.toLowerCase();
  const found = MOCK[key];
  if (found) return found;
  return {
    ok: false,
    error: { code: "NOT_FOUND", message: "Profile not found." },
  };
}
