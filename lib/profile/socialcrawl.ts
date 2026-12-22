import { randomUUID } from "node:crypto";
import type {
  InstagramPost,
  InstagramProfile,
  ProfileError,
  ProfileErrorCode,
  ProfileResponse,
} from "../types";
import { sanitizeProfileResponse } from "./ownership";
import { normalizeInstagramUsername } from "./username";

const BASE_URL = "https://www.socialcrawl.dev";
const ABOUT_PATH = "/v1/instagram/profile/about";
const POSTS_PATH = "/v1/instagram/profile/posts";
const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_RETRIES = 1;
const MAX_RETRY_DELAY_MS = 2_000;

type UnknownRecord = Record<string, unknown>;
type EndpointName = "about" | "posts";

export interface ProfileProviderResult {
  response: ProfileResponse;
  providerCreditsUsed: number | null;
}

interface SocialCrawlAuthor {
  username?: string | null;
  display_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  followers?: number | null;
  following?: number | null;
  posts_count?: number | null;
  verified?: boolean | null;
  private?: boolean | null;
}

export interface SocialCrawlAboutResponse {
  success?: boolean;
  data?: { author?: SocialCrawlAuthor | null } | null;
  credits_used?: number | null;
  credits_remaining?: number | null;
  request_id?: string | null;
  cached?: boolean | null;
}

interface SocialCrawlPost {
  id?: string | null;
  url?: string | null;
  author?: { username?: string | null } | null;
  content?: {
    thumbnail_url?: string | null;
    media_urls?: string | string[] | null;
  } | null;
  ext?: {
    media_type?: string | null;
    content_type?: string | null;
  } | null;
}

export interface SocialCrawlPostsResponse {
  success?: boolean;
  data?: { items?: Array<{ post?: SocialCrawlPost | null }> | null } | null;
  credits_used?: number | null;
  credits_remaining?: number | null;
  request_id?: string | null;
  cached?: boolean | null;
}

type EndpointResult =
  | { ok: true; payload: UnknownRecord; creditsUsed: number | null }
  | { ok: false; error: ProfileError; creditsUsed: number | null };

type AboutData = Omit<
  InstagramProfile,
  "recentPosts" | "recentPostsStatus" | "fetchedAt"
>;

export type AboutResult =
  | { ok: true; profile: AboutData }
  | { ok: false; error: ProfileError };

export type PostsResult =
  | {
      ok: true;
      posts: InstagramPost[];
      status: "available" | "empty" | "unavailable";
    }
  | { ok: false; error: ProfileError };

interface FetchOptions {
  apiKey: string;
  timeoutMs: number;
  maxRetries: number;
  fetchImpl: typeof fetch;
  sleep: (milliseconds: number) => Promise<void>;
  random: () => number;
  now: () => number;
  lookupId: string;
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

function asBoolean(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function providerErrorType(payload: unknown): string | null {
  if (!isRecord(payload) || !isRecord(payload.error)) return null;
  return asString(payload.error.type)?.toUpperCase() ?? null;
}

function normalizePost(row: unknown): InstagramPost | null {
  if (!isRecord(row) || !isRecord(row.post)) return null;
  const post = row.post;
  const content = isRecord(post.content) ? post.content : {};
  const ext = isRecord(post.ext) ? post.ext : {};
  const mediaUrls = Array.isArray(content.media_urls)
    ? content.media_urls
    : typeof content.media_urls === "string"
      ? [content.media_urls]
      : [];
  const thumbnailUrl =
    asString(content.thumbnail_url) ??
    mediaUrls.find((value): value is string => typeof value === "string") ??
    null;
  const id = asString(post.id);
  if (!id || !thumbnailUrl) return null;

  const mediaType = asString(ext.media_type) ?? asString(ext.content_type);
  return {
    id,
    thumbnailUrl,
    isVideo: mediaType === null ? null : mediaType === "video",
    url: asString(post.url),
    authorUsername: isRecord(post.author)
      ? normalizeInstagramUsername(post.author.username)
      : null,
  };
}

export function mapAboutResponse(payload: unknown): AboutResult {
  if (!isRecord(payload) || payload.success !== true || !isRecord(payload.data)) {
    return {
      ok: false,
      error: { code: "UPSTREAM_ERROR", message: "Invalid about response." },
    };
  }

  if (!isRecord(payload.data.author)) {
    return {
      ok: false,
      error: { code: "UPSTREAM_ERROR", message: "About data was incomplete." },
    };
  }

  const author = payload.data.author;
  const username = asString(author.username);
  if (!username) {
    return {
      ok: false,
      error: { code: "UPSTREAM_ERROR", message: "About data was incomplete." },
    };
  }
  if (asBoolean(author.private) === true) {
    return {
      ok: false,
      error: { code: "PRIVATE", message: "This account is private." },
    };
  }

  return {
    ok: true,
    profile: {
      username,
      fullName: asString(author.display_name),
      bio: asString(author.bio),
      avatarUrl: asString(author.avatar_url),
      followers: asNumber(author.followers),
      following: asNumber(author.following),
      posts: asNumber(author.posts_count),
      isVerified: asBoolean(author.verified),
    },
  };
}

export function mapPostsResponse(payload: unknown): PostsResult {
  if (
    !isRecord(payload) ||
    payload.success !== true ||
    !isRecord(payload.data) ||
    !Array.isArray(payload.data.items)
  ) {
    return {
      ok: false,
      error: { code: "UPSTREAM_ERROR", message: "Invalid posts response." },
    };
  }

  const posts = payload.data.items
    .map(normalizePost)
    .filter((post): post is InstagramPost => post !== null);
  const status =
    payload.data.items.length === 0
      ? "empty"
      : posts.length > 0
        ? "available"
        : "unavailable";

  return { ok: true, posts, status };
}

export function mergeProfileResponse(
  about: AboutResult,
  posts: PostsResult,
  fetchedAt: string,
): ProfileResponse {
  if (!about.ok) return about;
  return {
    ok: true,
    profile: {
      ...about.profile,
      recentPosts: posts.ok ? posts.posts : [],
      recentPostsStatus: posts.ok ? posts.status : "unavailable",
      fetchedAt,
    },
  };
}

function mapUpstreamError(status: number, payload: unknown): ProfileErrorCode {
  const type = providerErrorType(payload);
  if (status >= 500) return "UPSTREAM_UNAVAILABLE";
  if (status === 429) return "RATE_LIMITED";
  if (status === 408) return "UPSTREAM_TIMEOUT";
  if (status === 402 || type === "INSUFFICIENT_CREDITS") {
    return "INSUFFICIENT_CREDITS";
  }
  if (
    status === 401 ||
    status === 403 ||
    type === "INVALID_AUTH" ||
    type === "CONFIGURATION_ERROR" ||
    type === "IDEMPOTENCY_MISMATCH"
  ) {
    return "CONFIGURATION_ERROR";
  }
  if (type?.includes("NOT_FOUND")) return "NOT_FOUND";
  if (type?.includes("PRIVATE")) return "PRIVATE";
  if (type === "RATE_LIMITED" || type === "CONCURRENCY_LIMIT") {
    return "RATE_LIMITED";
  }
  if (type?.includes("TIMEOUT")) {
    return "UPSTREAM_TIMEOUT";
  }
  if (type === "SERVICE_UNAVAILABLE" || type === "INTERNAL_ERROR") {
    return "UPSTREAM_UNAVAILABLE";
  }
  return "UPSTREAM_ERROR";
}

function isRetryable(status: number, payload: unknown): boolean {
  const type = providerErrorType(payload);
  if (
    type === "INVALID_PARAMETER" ||
    type === "INVALID_AUTH" ||
    type === "INSUFFICIENT_CREDITS" ||
    type === "IDEMPOTENCY_MISMATCH" ||
    type === "CONFIGURATION_ERROR" ||
    type?.includes("PRIVATE") ||
    type?.includes("NOT_FOUND")
  ) {
    return false;
  }
  return (
    status === 429 ||
    [500, 502, 503].includes(status) ||
    type === "RATE_LIMITED" ||
    type === "CONCURRENCY_LIMIT" ||
    type === "UPSTREAM_ERROR" ||
    type === "SERVICE_UNAVAILABLE" ||
    type === "INTERNAL_ERROR"
  );
}

function retryDelayMs(
  response: Response,
  attempt: number,
  random: () => number,
  now: () => number,
): number | null {
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      const milliseconds = Math.ceil(seconds * 1_000);
      return milliseconds <= MAX_RETRY_DELAY_MS ? milliseconds : null;
    }
    const date = Date.parse(retryAfter);
    if (!Number.isNaN(date)) {
      const milliseconds = Math.max(0, date - now());
      return milliseconds <= MAX_RETRY_DELAY_MS ? milliseconds : null;
    }
  }
  return Math.min(
    MAX_RETRY_DELAY_MS,
    300 * 2 ** attempt + Math.floor(random() * 150),
  );
}

function readProviderMetadata(payload: unknown, response: Response) {
  const record = isRecord(payload) ? payload : {};
  const creditsHeader = response.headers.get("x-credits-used");
  const headerCredits = creditsHeader === null ? null : Number(creditsHeader);
  const remainingHeader = response.headers.get("x-credits-remaining");
  const headerCreditsRemaining =
    remainingHeader === null ? null : Number(remainingHeader);
  const cacheHeader = response.headers.get("x-cache");
  return {
    providerRequestId:
      asString(record.request_id) ?? response.headers.get("x-request-id"),
    providerCached:
      asBoolean(record.cached) ??
      (cacheHeader === null ? null : cacheHeader.toUpperCase() === "HIT"),
    creditsUsed:
      asNumber(record.credits_used) ??
      (headerCredits !== null && Number.isFinite(headerCredits)
        ? headerCredits
        : null),
    creditsRemaining:
      asNumber(record.credits_remaining) ??
      (headerCreditsRemaining !== null && Number.isFinite(headerCreditsRemaining)
        ? headerCreditsRemaining
        : null),
  };
}

async function fetchEndpoint(
  username: string,
  endpoint: EndpointName,
  idempotencyKey: string,
  options: FetchOptions,
): Promise<EndpointResult> {
  const path = endpoint === "about" ? ABOUT_PATH : POSTS_PATH;
  const url = new URL(path, BASE_URL);
  url.searchParams.set("handle", username);

  for (let attempt = 0; attempt <= options.maxRetries; attempt += 1) {
    const startedAt = options.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs);

    try {
      const response = await options.fetchImpl(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "x-api-key": options.apiKey,
          "Idempotency-Key": idempotencyKey,
        },
        signal: controller.signal,
        cache: "no-store",
      });
      const payload = await response.json().catch(() => null);
      const succeeded = response.ok && isRecord(payload) && payload.success === true;
      const errorCode = succeeded ? null : mapUpstreamError(response.status, payload);
      const metadata = readProviderMetadata(payload, response);
      console.info("SocialCrawl request", {
        lookupId: options.lookupId,
        endpoint: path,
        latencyMs: Math.max(0, options.now() - startedAt),
        httpStatus: response.status,
        ...metadata,
        normalizedErrorCode: errorCode,
        retryCount: attempt,
      });

      if (succeeded && isRecord(payload)) {
        return { ok: true, payload, creditsUsed: metadata.creditsUsed };
      }

      if (attempt < options.maxRetries && isRetryable(response.status, payload)) {
        const delay = retryDelayMs(
          response,
          attempt,
          options.random,
          options.now,
        );
        if (delay !== null) {
          await options.sleep(delay);
          continue;
        }
      }
      return {
        ok: false,
        error: {
          code: errorCode ?? "UPSTREAM_ERROR",
          message: `SocialCrawl ${endpoint} request failed.`,
        },
        creditsUsed: metadata.creditsUsed,
      };
    } catch (requestError) {
      const timedOut =
        requestError instanceof Error && requestError.name === "AbortError";
      const code: ProfileErrorCode = timedOut
        ? "UPSTREAM_TIMEOUT"
        : "NETWORK_ERROR";
      console.warn("SocialCrawl request failed", {
        lookupId: options.lookupId,
        endpoint: path,
        latencyMs: Math.max(0, options.now() - startedAt),
        httpStatus: null,
        providerRequestId: null,
        providerCached: null,
        creditsUsed: null,
        creditsRemaining: null,
        normalizedErrorCode: code,
        retryCount: attempt,
      });
      if (attempt < options.maxRetries) {
        await options.sleep(
          Math.min(
            MAX_RETRY_DELAY_MS,
            300 * 2 ** attempt + Math.floor(options.random() * 150),
          ),
        );
        continue;
      }
      return {
        ok: false,
        error: { code, message: `SocialCrawl ${endpoint} request failed.` },
        creditsUsed: null,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    ok: false,
    error: { code: "UPSTREAM_UNAVAILABLE", message: "Profile data is unavailable." },
    creditsUsed: null,
  };
}

export async function fetchSocialCrawlProfile(
  username: string,
  lookupId: string,
  options: {
    apiKey?: string;
    fetchPreferredAbout?: () => Promise<AboutResult | null>;
    timeoutMs?: number;
    maxRetries?: number;
    fetchImpl?: typeof fetch;
    sleep?: (milliseconds: number) => Promise<void>;
    random?: () => number;
    now?: () => number;
  } = {},
  cachedAbout?: InstagramProfile,
  claimProviderCall?: () => Promise<boolean>,
): Promise<ProfileProviderResult> {
  const apiKey = options.apiKey ?? process.env.SOCIALCRAWL_API_KEY;
  if (!apiKey) {
    return {
      response: {
        ok: false,
        error: { code: "CONFIGURATION_ERROR", message: "Profile lookup is not configured." },
      },
      providerCreditsUsed: 0,
    };
  }

  const requestOptions: FetchOptions = {
    apiKey,
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
    fetchImpl: options.fetchImpl ?? fetch,
    sleep:
      options.sleep ??
      ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))),
    random: options.random ?? Math.random,
    now: options.now ?? Date.now,
    lookupId,
  };

  let totalCreditsUsed: number | null = 0;

  function recordCall(creditsUsed: number | null) {
    if (totalCreditsUsed !== null && creditsUsed !== null) {
      totalCreditsUsed += creditsUsed;
    } else {
      totalCreditsUsed = null;
    }
  }

  const budgetErrorResponse: ProfileProviderResult = {
    response: {
      ok: false,
      error: {
        code: "FREE_VIEWER_BUDGET_REACHED",
        message: "Today's free viewer budget is fully used. Please try again tomorrow or choose Credits.",
        pricingUrl: "/pricing",
      },
    },
    providerCreditsUsed: totalCreditsUsed,
  };

  const about: AboutResult = cachedAbout
    ? {
        ok: true,
        profile: {
          username: cachedAbout.username,
          fullName: cachedAbout.fullName,
          bio: cachedAbout.bio,
          avatarUrl: cachedAbout.avatarUrl,
          followers: cachedAbout.followers,
          following: cachedAbout.following,
          posts: cachedAbout.posts,
          isVerified: cachedAbout.isVerified,
        },
      }
    : await (async () => {
        const preferred = await options.fetchPreferredAbout?.();
        if (preferred) return preferred;
        if (claimProviderCall && !(await claimProviderCall())) return budgetErrorResponse.response;
        const endpoint = await fetchEndpoint(username, "about", randomUUID(), requestOptions);
        recordCall(endpoint.creditsUsed);
        return endpoint.ok ? mapAboutResponse(endpoint.payload) : endpoint;
      })();
  if (!about.ok) return { response: about, providerCreditsUsed: totalCreditsUsed };

  if (claimProviderCall && !(await claimProviderCall())) return budgetErrorResponse;
  const postsEndpoint = await fetchEndpoint(username, "posts", randomUUID(), requestOptions);
  recordCall(postsEndpoint.creditsUsed);
  const posts = postsEndpoint.ok
    ? mapPostsResponse(postsEndpoint.payload)
    : postsEndpoint;
  if (!posts.ok) {
    console.warn("SocialCrawl posts lookup unavailable", {
      lookupId,
      code: posts.error.code,
    });
  }

  return {
    response: sanitizeProfileResponse(
      username,
      mergeProfileResponse(
        about,
        posts,
        cachedAbout?.fetchedAt ?? new Date().toISOString(),
      ),
    ),
    providerCreditsUsed: totalCreditsUsed,
  };
}
