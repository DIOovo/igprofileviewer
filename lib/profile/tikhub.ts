import "server-only";

import { mapAboutResponse, type AboutResult } from "./socialcrawl";
import { normalizeInstagramUsername } from "./username";

const PROFILE_ABOUT_URL = "https://api.tikhub.io/api/v1/instagram/v1/fetch_user_info_by_username";
const MAX_DAILY_ATTEMPTS = 60;
const REQUEST_TIMEOUT_MS = 8_000;

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function mediaUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? value : null;
  } catch {
    return null;
  }
}

export function mapTikHubProfileAbout(payload: unknown, username: string): AboutResult | null {
  const envelope = record(payload);
  const data = record(envelope?.data);
  const user = record(record(data?.data)?.user) ?? record(data?.user);
  if (envelope?.code !== 200 || !user || normalizeInstagramUsername(user.username) !== username) return null;
  if (user.is_private === true) {
    return { ok: false, error: { code: "PRIVATE", message: "This account is private." } };
  }
  const followers = record(user.edge_followed_by)?.count;
  const following = record(user.edge_follow)?.count;
  const posts = record(user.edge_owner_to_timeline_media)?.count;
  if (user.is_private !== false || !isCount(followers) || !isCount(following) || !isCount(posts)) return null;

  return mapAboutResponse({ success: true, data: { author: {
    username,
    display_name: user.full_name,
    bio: user.biography,
    avatar_url: mediaUrl(user.profile_pic_url_hd) ?? mediaUrl(user.profile_pic_url),
    followers,
    following,
    posts_count: posts,
    verified: user.is_verified,
    private: false,
  } } });
}

export async function fetchTikHubProfileAbout(
  username: string,
  lookupId: string,
  claimCall: (dailyLimit: number) => Promise<boolean>,
): Promise<AboutResult | null> {
  const key = process.env.TIKHUB_API_KEY?.trim();
  const configuredLimit = Number(process.env.TIKHUB_PROFILE_ABOUT_DAILY_LIMIT ?? 0);
  if (!key || !Number.isSafeInteger(configuredLimit) || configuredLimit < 1) return null;
  const dailyLimit = Math.min(configuredLimit, MAX_DAILY_ATTEMPTS);

  try {
    if (!await claimCall(dailyLimit)) return null;
    const url = new URL(PROFILE_ABOUT_URL);
    url.searchParams.set("username", username);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const payload: unknown = await response.json().catch(() => null);
    const result = response.ok ? mapTikHubProfileAbout(payload, username) : null;
    console.info("TikHub profile metadata", {
      lookupId, status: response.status, accepted: result !== null,
    });
    return result;
  } catch {
    console.warn("TikHub profile metadata unavailable", { lookupId });
    return null;
  }
}
