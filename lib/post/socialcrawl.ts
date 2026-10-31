import { randomUUID } from "node:crypto";
import type {
  InstagramPostDetail,
  PostLookupErrorCode,
  PostLookupResponse,
} from "@/lib/types";

const ENDPOINT = "https://www.socialcrawl.dev/v1/instagram/post";
const DEFAULT_TIMEOUT_MS = 15_000;

type RecordValue = Record<string, unknown>;

export interface PostProviderResult {
  response: PostLookupResponse;
  providerCreditsUsed: number | null;
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function errorType(payload: unknown): string {
  return isRecord(payload) && isRecord(payload.error)
    ? stringValue(payload.error.type)?.toUpperCase() ?? ""
    : "";
}

function mapError(status: number, payload: unknown): PostLookupErrorCode {
  const type = errorType(payload);
  if (type.includes("DELETED")) return "DELETED";
  if (status >= 500 || type === "SERVICE_UNAVAILABLE") return "UPSTREAM_UNAVAILABLE";
  if (type.includes("PRIVATE") || type.includes("UNAVAILABLE")) return "PRIVATE_OR_UNAVAILABLE";
  if (type.includes("NOT_FOUND") || status === 404) return "NOT_FOUND";
  if (status === 408 || type.includes("TIMEOUT")) return "UPSTREAM_TIMEOUT";
  if (status === 429 || type === "RATE_LIMITED" || type === "CONCURRENCY_LIMIT") return "RATE_LIMITED";
  if (status === 402 || type === "INSUFFICIENT_CREDITS") return "INSUFFICIENT_CREDITS";
  if (status === 401 || status === 403 || type === "INVALID_AUTH") return "CONFIGURATION_ERROR";
  return "UPSTREAM_ERROR";
}

export function mapSocialCrawlPost(payload: unknown): PostProviderResult {
  const creditsUsed = isRecord(payload) ? numberValue(payload.credits_used) : null;
  if (!isRecord(payload) || payload.success !== true || !isRecord(payload.data) || !isRecord(payload.data.post)) {
    return { response: { ok: false, error: { code: "UPSTREAM_ERROR", message: "Post data was incomplete." } }, providerCreditsUsed: creditsUsed };
  }

  const post = payload.data.post;
  const content = isRecord(post.content) ? post.content : {};
  const author = isRecord(post.author) ? post.author : {};
  const engagement = isRecord(post.engagement) ? post.engagement : {};
  const ext = isRecord(post.ext) ? post.ext : {};
  const flags = isRecord(post.flags) ? post.flags : {};
  if (flags.deleted === true) {
    return { response: { ok: false, error: { code: "DELETED", message: "This Instagram post has been deleted." } }, providerCreditsUsed: creditsUsed };
  }

  const id = stringValue(post.id);
  const url = stringValue(post.url);
  const username = stringValue(author.username);
  if (!id || !url || !username) {
    return { response: { ok: false, error: { code: "UPSTREAM_ERROR", message: "Post data was incomplete." } }, providerCreditsUsed: creditsUsed };
  }

  const rawMedia = content.media_urls;
  const mediaUrls = Array.isArray(rawMedia)
    ? rawMedia.filter((value): value is string => typeof value === "string" && value.length > 0)
    : typeof rawMedia === "string" && rawMedia.length > 0
      ? [rawMedia]
      : [];
  const rawType = stringValue(ext.media_type) ?? stringValue(ext.content_type);
  const mediaType: InstagramPostDetail["mediaType"] =
    rawType === "image" || rawType === "video" || rawType === "carousel" ? rawType : null;

  return {
    response: {
      ok: true,
      post: {
        id,
        url,
        caption: stringValue(content.text),
        thumbnailUrl: stringValue(content.thumbnail_url),
        mediaUrl: mediaUrls[0] ?? null,
        mediaType,
        authorUsername: username,
        authorDisplayName: stringValue(author.display_name),
        publishedAt: stringValue(post.published_at),
        likeCount: numberValue(engagement.likes),
        commentCount: numberValue(engagement.comments),
      },
    },
    providerCreditsUsed: creditsUsed,
  };
}

export async function fetchSocialCrawlPost(
  postUrl: string,
  lookupId: string,
  options: {
    apiKey?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    maxRetries?: number;
    sleep?: (milliseconds: number) => Promise<void>;
  } = {},
): Promise<PostProviderResult> {
  const apiKey = options.apiKey ?? process.env.SOCIALCRAWL_API_KEY;
  if (!apiKey) return { response: { ok: false, error: { code: "CONFIGURATION_ERROR", message: "Post lookup is not configured." } }, providerCreditsUsed: 0 };

  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const retries = options.maxRetries ?? 1;
  const idempotencyKey = randomUUID();
  const url = new URL(ENDPOINT);
  url.searchParams.set("url", postUrl);
  url.searchParams.set("trim", "true");

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    try {
      const response = await fetchImpl(url, {
        headers: { Accept: "application/json", "x-api-key": apiKey, "Idempotency-Key": idempotencyKey },
        signal: controller.signal,
        cache: "no-store",
      });
      const payload = await response.json().catch(() => null);
      const creditsUsed = isRecord(payload) ? numberValue(payload.credits_used) : null;
      console.info("SocialCrawl post request", {
        lookupId,
        httpStatus: response.status,
        providerRequestId: isRecord(payload) ? stringValue(payload.request_id) : null,
        creditsUsed,
        retryCount: attempt,
      });
      if (response.ok) return mapSocialCrawlPost(payload);
      const code = mapError(response.status, payload);
      if (attempt < retries && ["RATE_LIMITED", "UPSTREAM_UNAVAILABLE"].includes(code)) {
        await sleep(300 * (attempt + 1));
        continue;
      }
      return { response: { ok: false, error: { code, message: "This public post could not be loaded." } }, providerCreditsUsed: creditsUsed };
    } catch (cause) {
      const code: PostLookupErrorCode = cause instanceof Error && cause.name === "AbortError"
        ? "UPSTREAM_TIMEOUT"
        : "NETWORK_ERROR";
      if (attempt < retries) {
        await sleep(300 * (attempt + 1));
        continue;
      }
      return { response: { ok: false, error: { code, message: "The post provider is temporarily unavailable." } }, providerCreditsUsed: null };
    } finally {
      clearTimeout(timeout);
    }
  }

  return { response: { ok: false, error: { code: "UPSTREAM_UNAVAILABLE", message: "The post provider is temporarily unavailable." } }, providerCreditsUsed: null };
}
