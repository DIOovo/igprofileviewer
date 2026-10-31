import { randomUUID } from "node:crypto";
import type {
  HighlightDetailResponse,
  HighlightsErrorCode,
  HighlightsListResponse,
  InstagramHighlightItem,
  InstagramHighlightSummary,
} from "@/lib/types";

const LIST_ENDPOINT = "https://www.socialcrawl.dev/v1/instagram/highlights";
const DETAIL_ENDPOINT = "https://www.socialcrawl.dev/v1/instagram/highlight/detail";
const DEFAULT_TIMEOUT_MS = 15_000;

type RecordValue = Record<string, unknown>;

export interface HighlightsProviderResult<T extends HighlightsListResponse | HighlightDetailResponse> {
  response: T;
  providerCreditsUsed: number | null;
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function booleanValue(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function errorType(payload: unknown): string {
  return isRecord(payload) && isRecord(payload.error)
    ? stringValue(payload.error.type)?.toUpperCase() ?? ""
    : "";
}

function mapError(status: number, payload: unknown, detail: boolean): HighlightsErrorCode {
  const type = errorType(payload);
  if (status >= 500 || type === "SERVICE_UNAVAILABLE") return "UPSTREAM_UNAVAILABLE";
  if (status === 408 || type.includes("TIMEOUT")) return "UPSTREAM_TIMEOUT";
  if (status === 429 || type === "RATE_LIMITED" || type === "CONCURRENCY_LIMIT") return "RATE_LIMITED";
  if (status === 402 || type === "INSUFFICIENT_CREDITS") return "INSUFFICIENT_CREDITS";
  if (status === 401 || status === 403 && type === "INVALID_AUTH") return "CONFIGURATION_ERROR";
  if (detail && (status === 404 || type.includes("NOT_FOUND") || type.includes("DELETED") || type.includes("UNAVAILABLE"))) {
    return "HIGHLIGHT_UNAVAILABLE";
  }
  if (status === 403 || status === 404 || type.includes("PRIVATE") || type.includes("UNAVAILABLE") || type.includes("NOT_FOUND")) {
    return "PRIVATE_OR_UNAVAILABLE";
  }
  return "PROVIDER_ERROR";
}

function postFromItem(value: unknown): RecordValue | null {
  if (!isRecord(value)) return null;
  return isRecord(value.post) ? value.post : value;
}

function firstMediaUrl(value: unknown): string | null {
  if (typeof value === "string") return stringValue(value);
  if (!Array.isArray(value)) return null;
  return value.map(stringValue).find((item): item is string => Boolean(item)) ?? null;
}

function mapHighlightSummary(value: unknown): InstagramHighlightSummary | null {
  const post = postFromItem(value);
  if (!post) return null;
  const content = isRecord(post.content) ? post.content : {};
  const ext = isRecord(post.ext) ? post.ext : {};
  const id = stringValue(post.id) ?? stringValue(ext.highlight_id);
  const title = stringValue(content.text) ?? stringValue(ext.title) ?? stringValue(post.title);
  if (!id || !title) return null;
  return {
    id: id.replace(/^highlight:/, ""),
    title,
    coverUrl:
      stringValue(content.thumbnail_url)
      ?? stringValue(ext.cover_url)
      ?? firstMediaUrl(content.media_urls),
    itemCount:
      numberValue(ext.item_count)
      ?? numberValue(ext.items_count)
      ?? numberValue(post.item_count),
  };
}

function mapHighlightItem(value: unknown): InstagramHighlightItem | null {
  const post = postFromItem(value);
  if (!post) return null;
  const content = isRecord(post.content) ? post.content : {};
  const author = isRecord(post.author) ? post.author : {};
  const ext = isRecord(post.ext) ? post.ext : {};
  const id = stringValue(post.id);
  if (!id) return null;
  const rawType = stringValue(ext.media_type)?.toLowerCase();
  return {
    id,
    mediaUrl: firstMediaUrl(content.media_urls),
    thumbnailUrl: stringValue(content.thumbnail_url),
    mediaType: rawType === "image" || rawType === "video" ? rawType : null,
    publishedAt: stringValue(post.published_at),
    durationSeconds: numberValue(content.duration_seconds),
    caption: stringValue(content.text),
    authorUsername: stringValue(author.username),
    authorDisplayName: stringValue(author.display_name),
    authorAvatarUrl: stringValue(author.avatar_url),
    authorVerified: booleanValue(author.verified),
  };
}

export function mapSocialCrawlHighlightsList(payload: unknown, username: string): HighlightsListResponse {
  if (!isRecord(payload) || payload.success !== true || !isRecord(payload.data) || !Array.isArray(payload.data.items)) {
    return { ok: false, error: { code: "PROVIDER_ERROR", message: "Highlights data was incomplete." } };
  }
  const highlights = payload.data.items
    .map(mapHighlightSummary)
    .filter((item): item is InstagramHighlightSummary => item !== null);
  if (payload.data.items.length > 0 && highlights.length === 0) {
    return { ok: false, error: { code: "PROVIDER_ERROR", message: "Highlights data was incomplete." } };
  }
  if (highlights.length === 0) {
    return { ok: false, error: { code: "NO_HIGHLIGHTS", message: "No public highlights found." } };
  }
  return { ok: true, username, highlights };
}

export function mapSocialCrawlHighlightDetail(payload: unknown, highlightId: string): HighlightDetailResponse {
  if (!isRecord(payload) || payload.success !== true || !isRecord(payload.data) || !Array.isArray(payload.data.items)) {
    return { ok: false, error: { code: "PROVIDER_ERROR", message: "Highlight data was incomplete." } };
  }
  const items = payload.data.items
    .map(mapHighlightItem)
    .filter((item): item is InstagramHighlightItem => item !== null);
  if (items.length === 0) {
    return { ok: false, error: { code: "HIGHLIGHT_UNAVAILABLE", message: "This highlight is no longer available." } };
  }
  return { ok: true, highlightId, items };
}

async function fetchEndpoint<T extends HighlightsListResponse | HighlightDetailResponse>(
  endpoint: string,
  parameter: [string, string],
  lookupId: string,
  detail: boolean,
  map: (payload: unknown) => T,
  options: {
    apiKey?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    maxRetries?: number;
    sleep?: (milliseconds: number) => Promise<void>;
  } = {},
): Promise<HighlightsProviderResult<T>> {
  const apiKey = options.apiKey ?? process.env.SOCIALCRAWL_API_KEY;
  if (!apiKey) {
    return { response: { ok: false, error: { code: "CONFIGURATION_ERROR", message: "Highlights lookup is not configured." } } as T, providerCreditsUsed: 0 };
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const retries = options.maxRetries ?? 1;
  const idempotencyKey = randomUUID();
  const url = new URL(endpoint);
  url.searchParams.set(...parameter);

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
      console.info(detail ? "Highlights detail request" : "Highlights list request", {
        lookupId,
        httpStatus: response.status,
        requestId: isRecord(payload) ? stringValue(payload.request_id) : null,
        creditsUsed,
        retryCount: attempt,
      });
      if (response.ok) return { response: map(payload), providerCreditsUsed: creditsUsed };
      const code = mapError(response.status, payload, detail);
      if (attempt < retries && ["RATE_LIMITED", "UPSTREAM_UNAVAILABLE"].includes(code)) {
        await sleep(300 * (attempt + 1));
        continue;
      }
      const message = detail
        ? code === "HIGHLIGHT_UNAVAILABLE" ? "This highlight is no longer available." : "We couldn't load this highlight right now."
        : code === "PRIVATE_OR_UNAVAILABLE" ? "Private or unavailable account." : "We couldn't load highlights right now.";
      return { response: { ok: false, error: { code, message } } as T, providerCreditsUsed: creditsUsed };
    } catch (cause) {
      const code: HighlightsErrorCode = cause instanceof Error && cause.name === "AbortError"
        ? "UPSTREAM_TIMEOUT"
        : "NETWORK_ERROR";
      if (attempt < retries) {
        await sleep(300 * (attempt + 1));
        continue;
      }
      return { response: { ok: false, error: { code, message: detail ? "We couldn't load this highlight right now." : "We couldn't load highlights right now." } } as T, providerCreditsUsed: null };
    } finally {
      clearTimeout(timeout);
    }
  }
  return { response: { ok: false, error: { code: "UPSTREAM_UNAVAILABLE", message: "Highlights are temporarily unavailable." } } as T, providerCreditsUsed: null };
}

export function fetchSocialCrawlHighlightsList(
  username: string,
  lookupId: string,
  options?: Parameters<typeof fetchEndpoint>[5],
): Promise<HighlightsProviderResult<HighlightsListResponse>> {
  return fetchEndpoint(
    LIST_ENDPOINT,
    ["handle", username],
    lookupId,
    false,
    (payload) => mapSocialCrawlHighlightsList(payload, username),
    options,
  );
}

export function fetchSocialCrawlHighlightDetail(
  highlightId: string,
  lookupId: string,
  options?: Parameters<typeof fetchEndpoint>[5],
): Promise<HighlightsProviderResult<HighlightDetailResponse>> {
  return fetchEndpoint(
    DETAIL_ENDPOINT,
    ["id", highlightId],
    lookupId,
    true,
    (payload) => mapSocialCrawlHighlightDetail(payload, highlightId),
    options,
  );
}
