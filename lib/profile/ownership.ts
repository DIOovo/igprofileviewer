import type { InstagramPost, ProfileResponse } from "../types";
import { normalizeInstagramUsername } from "./username";

function postUrlOwner(url: string | null): { valid: boolean; username: string | null } {
  if (url === null) return { valid: true, username: null };

  try {
    const parsed = new URL(url);
    if (
      parsed.protocol !== "https:" ||
      !["instagram.com", "www.instagram.com"].includes(parsed.hostname.toLowerCase())
    ) {
      return { valid: false, username: null };
    }

    const segments = parsed.pathname.split("/").filter(Boolean);
    const mediaPath = (value: string) => ["p", "reel", "tv"].includes(value);
    if (segments.length === 2 && mediaPath(segments[0])) {
      return { valid: true, username: null };
    }
    if (segments.length === 3 && mediaPath(segments[1])) {
      const username = normalizeInstagramUsername(segments[0]);
      return { valid: username !== null, username };
    }
  } catch {
    // Invalid URLs cannot establish post ownership.
  }

  return { valid: false, username: null };
}

export function filterRecentPostsForProfile(
  expectedUsername: string,
  posts: InstagramPost[],
): InstagramPost[] {
  const expected = normalizeInstagramUsername(expectedUsername);
  if (!expected) return [];

  return posts.filter((post) => {
    const author = post.authorUsername
      ? normalizeInstagramUsername(post.authorUsername)
      : null;
    if (post.authorUsername && !author) return false;
    if (author && author !== expected) return false;

    const urlOwner = postUrlOwner(post.url);
    if (!urlOwner.valid || (urlOwner.username && urlOwner.username !== expected)) {
      return false;
    }

    return author === expected || urlOwner.username === expected;
  });
}

export function sanitizeProfileResponse(
  expectedUsername: string,
  response: ProfileResponse,
): ProfileResponse;
export function sanitizeProfileResponse(
  expectedUsername: string,
  response: null,
): null;
export function sanitizeProfileResponse(
  expectedUsername: string,
  response: ProfileResponse | null,
): ProfileResponse | null;
export function sanitizeProfileResponse(
  expectedUsername: string,
  response: ProfileResponse | null,
): ProfileResponse | null {
  if (!response?.ok) return response;

  const recentPosts = filterRecentPostsForProfile(
    expectedUsername,
    response.profile.recentPosts,
  );
  const recentPostsStatus =
    response.profile.recentPostsStatus === "unavailable"
      ? "unavailable"
      : recentPosts.length < 3
        ? "insufficient"
        : "available";

  if (
    recentPosts.length === response.profile.recentPosts.length &&
    recentPostsStatus === response.profile.recentPostsStatus
  ) {
    return response;
  }

  return {
    ok: true,
    profile: { ...response.profile, recentPosts, recentPostsStatus },
  };
}
