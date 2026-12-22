import "server-only";

import { sanitizeProfileResponse } from "@/lib/profile/ownership";
import type { ProfileProviderResult } from "@/lib/profile/socialcrawl";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import type { InstagramPost, ProfileResponse } from "@/lib/types";

const PROFILE_URL = "https://api.sandbase.ai/v1/api/instagram/v1/user-info-by-username-v2";
const REQUEST_TIMEOUT_MS = 8_000;
const MAX_DAILY_ATTEMPTS = 60;
const PROFILE_PREVIEW_COUNT = 3;

type JsonObject = Record<string, unknown>;
type RequestResult =
  | { kind: "data"; data: JsonObject }
  | { kind: "uncertain"; code: "UPSTREAM_TIMEOUT" | "NETWORK_ERROR" };

function object(value: unknown): JsonObject | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : undefined;
}

function string(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function number(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function boolean(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function id(value: unknown): string | null {
  return typeof value === "number" && Number.isSafeInteger(value) ? String(value) : string(value);
}

function mediaUrl(value: unknown): string | null {
  const raw = string(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password ? raw : null;
  } catch {
    return null;
  }
}

function payloadData(payload: unknown): JsonObject | undefined {
  const envelope = object(payload);
  const outputs = envelope?.outputs ?? payload;
  const output = object(Array.isArray(outputs) ? outputs[0] : outputs);
  const data = object(output?.data);
  if (envelope?.error || output?.error || data?.error || output?.success === false || data?.success === false) {
    return undefined;
  }
  return object(data?.data) ?? data;
}

async function request(
  username: string,
  lookupId: string,
  claimCall: (dailyLimit: number) => Promise<boolean>,
): Promise<RequestResult | null> {
  const apiKey = process.env.SANDBASE_API_KEY?.trim();
  const configuredLimit = Number(process.env.SANDBASE_PROFILE_DAILY_LIMIT ?? 0);
  if (!apiKey || !Number.isSafeInteger(configuredLimit) || configuredLimit < 1) return null;
  const dailyLimit = Math.min(configuredLimit, MAX_DAILY_ATTEMPTS);

  const allowed = await claimCall(dailyLimit).catch(() => {
    console.warn("SandBase Profile quota store unavailable", { lookupId });
    return false;
  });
  if (!allowed) return null;

  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(PROFILE_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ username }),
      cache: "no-store",
      redirect: "error",
      signal,
    });
    const taskId = response.headers.get("x-task-id");
    console.info("SandBase Profile lookup", { lookupId, httpStatus: response.status, taskId });
    if (!response.ok) {
      // Gateways can return timeout statuses even when the upstream is still working.
      if ([408, 504].includes(response.status)) return { kind: "uncertain", code: "UPSTREAM_TIMEOUT" };
      if (response.status >= 500 && taskId) return { kind: "uncertain", code: "NETWORK_ERROR" };
      return null;
    }
    const payload: unknown = await response.json().catch((cause: unknown) => {
      if (cause instanceof SyntaxError) return null;
      throw cause;
    });
    const data = payloadData(payload);
    return data ? { kind: "data", data } : null;
  } catch {
    const code = signal.aborted ? "UPSTREAM_TIMEOUT" : "NETWORK_ERROR";
    console.warn("SandBase Profile request outcome unknown", { lookupId, code });
    return { kind: "uncertain", code };
  }
}

function mapProfile(data: JsonObject, username: string): ProfileResponse | null {
  if (normalizeInstagramUsername(data.username) !== username) return null;
  if (data.is_private === true) {
    return { ok: false, error: { code: "PRIVATE", message: "This account is private." } };
  }
  const timeline = object(data.edge_owner_to_timeline_media);
  const posts = number(timeline?.count);
  const followers = number(object(data.edge_followed_by)?.count);
  const following = number(object(data.edge_follow)?.count);
  if (data.is_private !== false || !Array.isArray(timeline?.edges) || posts === null || followers === null || following === null) return null;

  const recentPosts = timeline.edges.flatMap((edge): InstagramPost[] => {
    const node = object(object(edge)?.node);
    const owner = object(node?.owner);
    const thumbnailUrl = mediaUrl(node?.thumbnail_src) ?? mediaUrl(node?.display_url);
    const shortcode = string(node?.shortcode);
    const postId = id(node?.id);
    if (!postId || !thumbnailUrl || !shortcode || !/^[\w-]+$/.test(shortcode)
      || normalizeInstagramUsername(owner?.username) !== username) return [];
    return [{
      id: postId,
      thumbnailUrl,
      isVideo: boolean(node?.is_video),
      url: `https://www.instagram.com/p/${shortcode}/`,
      authorUsername: username,
    }];
  });

  const distinctPosts = [...new Map(recentPosts.map((post) => [post.id, post])).values()];
  if (distinctPosts.length < Math.min(posts, PROFILE_PREVIEW_COUNT)) return null;

  return sanitizeProfileResponse(username, {
    ok: true,
    profile: {
      username,
      fullName: string(data.full_name),
      bio: string(data.biography),
      avatarUrl: mediaUrl(data.profile_pic_url_hd) ?? mediaUrl(data.profile_pic_url),
      followers,
      following,
      posts,
      isVerified: boolean(data.is_verified),
      recentPosts: distinctPosts,
      recentPostsStatus: distinctPosts.length ? "available" : "empty",
      fetchedAt: new Date().toISOString(),
    },
  });
}

export async function fetchSandbaseProfile(
  username: string,
  lookupId: string,
  claimCall: (dailyLimit: number) => Promise<boolean>,
): Promise<ProfileProviderResult | null> {
  const result = await request(username, lookupId, claimCall);
  if (!result) return null;
  if (result.kind === "uncertain") {
    return {
      response: { ok: false, error: { code: result.code, message: "Profile data is temporarily unavailable." } },
      providerCreditsUsed: null,
    };
  }
  const response = mapProfile(result.data, username);
  // This field counts SocialCrawl credits. SandBase activity is logged with its own task ID.
  return response ? { response, providerCreditsUsed: 0 } : null;
}
