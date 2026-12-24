import "server-only";

import { sanitizeProfileResponse } from "@/lib/profile/ownership";
import type { ProfileProviderResult } from "@/lib/profile/socialcrawl";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import type { TaggedPost, TaggedResponse } from "@/lib/tagged/types";
import type { StoryProviderResult } from "@/lib/stories/socialcrawl";
import type {
  InstagramPost,
  InstagramStoryItem,
  ProfileResponse,
  StoryLookupResponse,
} from "@/lib/types";

const API_URL = "https://api.sandbase.ai/v1/api/instagram/";
const PROFILE_ENDPOINT = "v2/user-info";
const POSTS_ENDPOINT = "v2/user-posts";
const STORIES_ENDPOINT = "v2/user-stories";
const TAGGED_ENDPOINT = "v1/user-tagged-posts";
const POST_INFO_ENDPOINT = "v2/post-info";
const TAGGED_PREVIEW_COUNT = 3;
const REQUEST_TIMEOUT_MS = 8_000;
const MAX_DAILY_ATTEMPTS = 60;
const PROFILE_PREVIEW_COUNT = 3;

type JsonObject = Record<string, unknown>;
type ViewerEndpoint = typeof PROFILE_ENDPOINT | typeof POSTS_ENDPOINT | typeof STORIES_ENDPOINT;
type Endpoint = ViewerEndpoint | typeof TAGGED_ENDPOINT | typeof POST_INFO_ENDPOINT;
type ClaimCall = (dailyLimit: number) => Promise<boolean>;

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
  endpoint: ViewerEndpoint,
  username: string,
  lookupId: string,
  claimCall: ClaimCall,
): Promise<JsonObject | null> {
  const apiKey = process.env.SANDBASE_API_KEY?.trim();
  const configuredLimit = Number((endpoint === STORIES_ENDPOINT
    ? process.env.SANDBASE_STORIES_DAILY_LIMIT
    : process.env.SANDBASE_PROFILE_DAILY_LIMIT) ?? 0);
  if (!apiKey || !Number.isSafeInteger(configuredLimit) || configuredLimit < 1) return null;
  const dailyLimit = Math.min(configuredLimit, MAX_DAILY_ATTEMPTS);

  const allowed = await claimCall(dailyLimit).catch(() => {
    console.warn("SandBase quota store unavailable", { endpoint, lookupId });
    return false;
  });
  if (!allowed) return null;

  return fetchInstagramData(endpoint, { username }, lookupId, apiKey);
}

async function fetchInstagramData(
  endpoint: Endpoint,
  parameters: JsonObject,
  lookupId: string,
  apiKey: string,
): Promise<JsonObject | null> {
  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(new URL(endpoint, API_URL), {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(parameters),
      cache: "no-store",
      redirect: "error",
      signal,
    });
    const taskId = response.headers.get("x-task-id");
    console.info("SandBase lookup", { endpoint, lookupId, httpStatus: response.status, taskId });
    if (!response.ok) return null;
    return payloadData(await response.json()) ?? null;
  } catch {
    const code = signal.aborted ? "UPSTREAM_TIMEOUT" : "NETWORK_ERROR";
    console.warn("SandBase request outcome unknown", { endpoint, lookupId, code });
    // Keep the reserved attempt. The caller may fall back without retrying SandBase.
    return null;
  }
}

function firstMedia(value: unknown): string | null {
  if (!Array.isArray(value)) return null;
  for (const candidate of value) {
    const url = mediaUrl(object(candidate)?.url);
    if (url) return url;
  }
  return null;
}

function isoTime(value: unknown): string | null {
  const seconds = number(value);
  const date = new Date((seconds ?? NaN) * 1_000);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function mapStories(data: JsonObject, username: string): StoryLookupResponse | null {
  const account = object(object(data.additional_data)?.user);
  if (account?.username !== undefined && normalizeInstagramUsername(account.username) !== username) return null;
  if (account?.is_private === true) {
    return { ok: false, error: { code: "PRIVATE_OR_UNAVAILABLE", message: "This account is private or unavailable." } };
  }
  const publicAccount = account?.is_private === false && normalizeInstagramUsername(account.username) === username;
  if (!Array.isArray(data.items) || (data.count !== undefined && data.count !== data.items.length)) return null;
  if (!data.items.length && !publicAccount) return null;

  const stories: InstagramStoryItem[] = [];
  const now = Date.now() / 1_000;
  for (const value of data.items) {
    const item = object(value);
    if (!item) return null;
    const owner = object(item.user);
    if (owner?.username !== undefined && normalizeInstagramUsername(owner.username) !== username) return null;
    if (owner?.is_private === true || item.is_close_friends === true || item.is_besties_media === true
      || item.audience === "besties" || item.audience === "close_friends") continue;
    const publicOwner = owner?.is_private === false && normalizeInstagramUsername(owner.username) === username;
    if (!publicAccount && !publicOwner) return null;

    const takenAt = number(item.taken_at);
    const expiry = number(item.expiring_at) ?? (takenAt === null ? null : takenAt + 86_400);
    if (expiry === null || (takenAt !== null && takenAt > now)) return null;
    if (expiry <= now) continue;

    const storyId = id(item.id) ?? id(item.pk) ?? string(item.code);
    const image = firstMedia(object(item.image_versions)?.items);
    const video = firstMedia(item.video_versions);
    const videoStory = item.media_type === 2 || item.media_type === "video" || video !== null || item.has_audio === true;
    const url = videoStory ? video : image;
    if (!storyId || !url) return null;

    const author = owner ?? account;
    stories.push({
      id: storyId,
      mediaType: videoStory ? "video" : "image",
      mediaUrl: url,
      thumbnailUrl: videoStory ? image : null,
      durationSeconds: number(item.video_duration),
      publishedAt: isoTime(takenAt),
      caption: string(object(item.caption)?.text),
      author: author ? { username, displayName: string(author.full_name), verified: boolean(author.is_verified) } : null,
    });
  }
  return { ok: true, status: stories.length ? "ACTIVE_STORIES" : "NO_ACTIVE_STORIES", account: { username }, stories };
}

function mapRecentPosts(data: JsonObject, username: string, accountId: string | null): InstagramPost[] {
  const feedUser = object(data.user);
  if (normalizeInstagramUsername(feedUser?.username) !== username || feedUser?.is_private === true
    || (accountId && id(feedUser?.pk ?? feedUser?.id) !== accountId) || !Array.isArray(data.items)) return [];

  const posts = new Map<string, InstagramPost>();
  for (const value of data.items) {
    const post = object(value);
    const owner = object(post?.user);
    const ownerId = id(owner?.pk ?? owner?.id);
    const ownerUsername = normalizeInstagramUsername(owner?.username);
    const ownsPost = ownerUsername
      ? ownerUsername === username && (!ownerId || !accountId || ownerId === accountId)
      : Boolean(accountId && ownerId === accountId);
    const postId = id(post?.pk ?? post?.id);
    const shortcode = string(post?.code);
    const thumbnailUrl = firstMedia(object(post?.image_versions2)?.candidates)
      ?? firstMedia(object(post?.image_versions)?.items);
    if (!ownsPost || owner?.is_private === true || !postId || !shortcode || !/^[\w-]+$/.test(shortcode)
      || !thumbnailUrl) continue;

    posts.set(postId, {
      id: postId,
      thumbnailUrl,
      isVideo: post?.media_type === 2 || post?.product_type === "clips",
      url: `https://www.instagram.com/p/${shortcode}/`,
      authorUsername: username,
    });
  }
  return [...posts.values()];
}

export async function fetchSandbaseProfile(
  username: string,
  lookupId: string,
  claimCall: ClaimCall,
): Promise<ProfileProviderResult | null> {
  const data = await request(PROFILE_ENDPOINT, username, lookupId, claimCall);
  if (!data || normalizeInstagramUsername(data.username) !== username) return null;
  if (data.is_private === true) {
    return {
      response: { ok: false, error: { code: "PRIVATE", message: "This account is private." } },
      providerCreditsUsed: 0,
    };
  }
  const posts = number(data.media_count);
  const followers = number(data.follower_count);
  const following = number(data.following_count);
  if (data.is_private !== false || posts === null || followers === null || following === null) return null;

  let recentPosts: InstagramPost[] = [];
  if (posts > 0) {
    const feed = await request(POSTS_ENDPOINT, username, lookupId, claimCall);
    if (!feed) return null;
    recentPosts = mapRecentPosts(feed, username, id(data.pk ?? data.id));
    if (recentPosts.length < Math.min(posts, PROFILE_PREVIEW_COUNT)) return null;
  }

  const response: ProfileResponse = {
    ok: true,
    profile: {
      username,
      fullName: string(data.full_name),
      bio: string(data.biography),
      avatarUrl: mediaUrl(object(data.hd_profile_pic_url_info)?.url) ?? mediaUrl(data.profile_pic_url),
      followers,
      following,
      posts,
      isVerified: boolean(data.is_verified),
      recentPosts,
      recentPostsStatus: recentPosts.length ? "available" : "empty",
      fetchedAt: new Date().toISOString(),
    },
  };
  // This field tracks SocialCrawl credits. SandBase charges are identified by task ID.
  return { response: sanitizeProfileResponse(username, response), providerCreditsUsed: 0 };
}

export async function fetchSandbaseStories(
  username: string,
  lookupId: string,
  claimCall: ClaimCall,
): Promise<StoryProviderResult | null> {
  const data = await request(STORIES_ENDPOINT, username, lookupId, claimCall);
  const response = data ? mapStories(data, username) : null;
  if (!response) return null;
  return {
    response,
    // The task ID in runtime logs can be reconciled with SandBase's USD settlement.
    providerCreditsUsed: 0,
    diagnostics: {
      dropped: 0,
      hasMore: false,
      total: response.ok ? response.stories.length : null,
      pageSize: null,
    },
  };
}

function taggedThumbnail(value: unknown): string | null {
  const candidate = mediaUrl(value);
  if (!candidate) return null;
  const hostname = new URL(candidate).hostname;
  return hostname.endsWith(".cdninstagram.com") || hostname.endsWith(".fbcdn.net") ? candidate : null;
}

function mapTaggedPost(value: unknown): (TaggedPost & { code: string }) | null {
  const post = object(object(value)?.node);
  const owner = object(post?.owner ?? post?.user);
  const author = normalizeInstagramUsername(owner?.username);
  const code = string(post?.code ?? post?.shortcode);

  if (!post || !author || owner?.is_private !== false || owner.is_unpublished === true
    || post.is_internal_only === true || post.is_fb_only === true
    || post.is_close_friends === true || post.is_besties_media === true
    || (post.visibility != null && post.visibility !== "public")
    || (post.audience != null && post.audience !== "everyone" && post.audience !== "public")
    || !code || !/^[A-Za-z0-9_-]{1,64}$/.test(code)) return null;

  const thumbnailUrl = taggedThumbnail(firstMedia(object(post.image_versions2)?.candidates))
    ?? taggedThumbnail(post.display_uri ?? post.display_url);
  if (!thumbnailUrl) return null;

  return {
    code,
    url: `https://www.instagram.com/p/${code}/`,
    thumbnailUrl,
    author,
    publishedAt: isoTime(post.taken_at ?? post.taken_at_timestamp),
    kind: post.media_type === 8 || number(post.carousel_media_count) ? "carousel"
      : post.media_type === 2 || post.is_video === true ? "video" : "photo",
  };
}

function taggedError(code: string, message: string): TaggedResponse {
  return { ok: false, error: { code, message } };
}

export async function fetchSandbaseTaggedPosts(
  username: string,
  lookupId: string,
  claimCall: () => Promise<boolean>,
): Promise<TaggedResponse> {
  const apiKey = process.env.SANDBASE_API_KEY?.trim();
  if (!apiKey) return taggedError("UNAVAILABLE", "Tagged posts are temporarily unavailable.");

  const budget = () => taggedError("BUDGET_REACHED", "Today's tagged lookup capacity has been reached. Try again tomorrow.");
  if (!await claimCall()) return budget();
  const user = await fetchInstagramData(PROFILE_ENDPOINT, { username }, lookupId, apiKey);
  if (normalizeInstagramUsername(user?.username) !== username || typeof user?.is_private !== "boolean") {
    return taggedError("ACCOUNT_UNAVAILABLE", "This username could not be verified. Check the spelling and try again.");
  }
  if (user.is_private) return taggedError("PRIVATE", "Only public Instagram accounts are supported.");
  const userId = id(user.pk ?? user.id);
  if (!userId || !/^\d{1,30}$/.test(userId)) return taggedError("UNAVAILABLE", "Tagged posts are temporarily unavailable.");

  if (!await claimCall()) return budget();
  const feed = await fetchInstagramData(TAGGED_ENDPOINT, { user_id: userId, count: 12 }, lookupId, apiKey);
  const edges = object((object(feed?.user) ?? feed)?.edge_user_to_photos_of_you)?.edges;
  if (!Array.isArray(edges)) return taggedError("UNAVAILABLE", "Tagged posts are temporarily unavailable.");

  const posts = new Map<string, TaggedPost & { code: string }>();
  for (const edge of edges.slice(0, 12)) {
    const item = mapTaggedPost(edge);
    if (item && !posts.has(item.code)) posts.set(item.code, item);
    if (posts.size === TAGGED_PREVIEW_COUNT) break;
  }

  // Some tagged feeds omit publication dates. Add dates to the preview from the
  // original posts, keeping every detail request within the same upstream cap.
  const previews = await Promise.all([...posts.values()].map(async ({ code, ...post }) => {
    if (post.publishedAt || !await claimCall()) return post;
    const details = await fetchInstagramData(POST_INFO_ENDPOINT, { code_or_url: code }, lookupId, apiKey);
    if (!details || details.code !== code) return post;
    const owner = object(details.user ?? details.owner);
    if (owner?.is_private === true || details.is_close_friends === true || details.is_besties_media === true
      || details.is_internal_only === true || details.is_fb_only === true
      || (details.audience != null && details.audience !== "public" && details.audience !== "everyone")) return null;
    if (owner?.is_private !== false || normalizeInstagramUsername(owner.username) !== post.author) return post;
    return { ...post, publishedAt: isoTime(details.taken_at ?? details.taken_at_timestamp) };
  }));
  return { ok: true, username, posts: previews.filter((post) => post !== null) };
}
