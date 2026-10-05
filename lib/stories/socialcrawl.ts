import { randomUUID } from "node:crypto";
import type {
  InstagramStoryItem,
  StoryLookupErrorCode,
  StoryLookupResponse,
} from "@/lib/types";

const STORIES_ENDPOINT = "https://www.socialcrawl.dev/v1/instagram/stories";
const DEFAULT_TIMEOUT_MS = 15_000;

type RecordValue = Record<string, unknown>;

export interface StoryProviderDiagnostics {
  dropped: number;
  hasMore: boolean;
  total: number | null;
  pageSize: number | null;
}

export interface StoryProviderResult {
  response: StoryLookupResponse;
  providerCreditsUsed: number | null;
  diagnostics: StoryProviderDiagnostics;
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

function httpsUrl(value: unknown): string | null {
  const raw = stringValue(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function firstMediaUrl(value: unknown): string | null {
  if (typeof value === "string") return httpsUrl(value);
  if (!Array.isArray(value)) return null;
  for (const candidate of value) {
    const direct = httpsUrl(candidate);
    if (direct) return direct;
    if (isRecord(candidate)) {
      const nested = httpsUrl(candidate.url) ?? httpsUrl(candidate.media_url) ?? httpsUrl(candidate.src);
      if (nested) return nested;
    }
  }
  return null;
}

function errorType(payload: unknown): string {
  return isRecord(payload) && isRecord(payload.error)
    ? stringValue(payload.error.type)?.toUpperCase() ?? ""
    : "";
}

function mapError(status: number, payload: unknown): StoryLookupErrorCode {
  const type = errorType(payload);
  if (status >= 500 || type === "SERVICE_UNAVAILABLE") return "UPSTREAM_UNAVAILABLE";
  if (status === 408 || type.includes("TIMEOUT")) return "UPSTREAM_TIMEOUT";
  if (status === 429 || type === "RATE_LIMITED" || type === "CONCURRENCY_LIMIT") return "RATE_LIMITED";
  if (status === 402 || type === "INSUFFICIENT_CREDITS") return "INSUFFICIENT_CREDITS";
  if (status === 401 || (status === 403 && type === "INVALID_AUTH")) return "CONFIGURATION_ERROR";
  if (type.includes("PRIVATE") || type.includes("UNAVAILABLE")) return "PRIVATE_OR_UNAVAILABLE";
  if (status === 404 || type.includes("NOT_FOUND")) return "ACCOUNT_NOT_FOUND";
  return "PROVIDER_ERROR";
}

function publicMessage(code: StoryLookupErrorCode): string {
  if (code === "ACCOUNT_NOT_FOUND") return "We couldn't find that public account.";
  if (code === "PRIVATE_OR_UNAVAILABLE") return "This account is private or unavailable.";
  if (code === "CONFIGURATION_ERROR") return "Story lookup is not configured.";
  return "We couldn't load the stories right now. Please try again.";
}

function postFromItem(value: unknown): RecordValue | null {
  if (!isRecord(value)) return null;
  return isRecord(value.post) ? value.post : null;
}

function mapStoryItem(value: unknown): InstagramStoryItem | null {
  const post = postFromItem(value);
  if (!post) return null;
  const content = isRecord(post.content) ? post.content : {};
  const ext = isRecord(post.ext) ? post.ext : {};
  const author = isRecord(post.author) ? post.author : {};
  const id = stringValue(post.id);
  const mediaUrl = firstMediaUrl(content.media_urls);
  const rawType = stringValue(ext.media_type)?.toLowerCase();
  if (!id || !mediaUrl || (rawType !== "image" && rawType !== "video")) return null;

  const authorUsername = stringValue(author.username);
  return {
    id,
    mediaType: rawType,
    mediaUrl,
    thumbnailUrl: httpsUrl(content.thumbnail_url),
    durationSeconds: numberValue(content.duration_seconds),
    publishedAt: stringValue(post.published_at),
    caption: stringValue(content.text),
    author: authorUsername ? {
      username: authorUsername,
      displayName: stringValue(author.display_name),
      verified: booleanValue(author.verified),
    } : null,
  };
}

function emptyDiagnostics(): StoryProviderDiagnostics {
  return { dropped: 0, hasMore: false, total: null, pageSize: null };
}

export function mapSocialCrawlStories(payload: unknown, username: string): StoryProviderResult {
  if (!isRecord(payload) || payload.success !== true || !isRecord(payload.data) || !Array.isArray(payload.data.items)) {
    return {
      response: { ok: false, error: { code: "PROVIDER_ERROR", message: "We couldn't load the stories right now. Please try again." } },
      providerCreditsUsed: isRecord(payload) ? numberValue(payload.credits_used) : null,
      diagnostics: emptyDiagnostics(),
    };
  }

  const pagination = isRecord(payload.pagination) ? payload.pagination : {};
  const stories = payload.data.items
    .map(mapStoryItem)
    .filter((item): item is InstagramStoryItem => item !== null);
  const upstreamDropped = numberValue(payload.data.dropped) ?? 0;
  const diagnostics = {
    dropped: upstreamDropped + Math.max(0, payload.data.items.length - stories.length),
    hasMore: pagination.has_more === true,
    total: numberValue(payload.data.total),
    pageSize: numberValue(pagination.page_size),
  };
  const response: StoryLookupResponse = stories.length > 0
    ? { ok: true, status: "ACTIVE_STORIES", account: { username }, stories }
    : { ok: true, status: "NO_ACTIVE_STORIES", account: { username }, stories: [] };
  return {
    response,
    providerCreditsUsed: numberValue(payload.credits_used),
    diagnostics,
  };
}

export async function fetchSocialCrawlStories(
  username: string,
  lookupId: string,
  options: {
    apiKey?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    maxRetries?: number;
    sleep?: (milliseconds: number) => Promise<void>;
  } = {},
): Promise<StoryProviderResult> {
  const apiKey = options.apiKey ?? process.env.SOCIALCRAWL_API_KEY;
  if (!apiKey) {
    return {
      response: { ok: false, error: { code: "CONFIGURATION_ERROR", message: publicMessage("CONFIGURATION_ERROR") } },
      providerCreditsUsed: null,
      diagnostics: emptyDiagnostics(),
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const retries = options.maxRetries ?? 0;
  const idempotencyKey = randomUUID();
  const url = new URL(STORIES_ENDPOINT);
  url.searchParams.set("handle", username);
  url.searchParams.set("safe_url", "true");

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    try {
      const response = await fetchImpl(url, {
        headers: {
          Accept: "application/json",
          "x-api-key": apiKey,
          "Idempotency-Key": idempotencyKey,
        },
        signal: controller.signal,
        cache: "no-store",
      });
      const payload = await response.json().catch(() => null);
      const providerCreditsUsed = isRecord(payload) ? numberValue(payload.credits_used) : null;
      if (response.ok) {
        const mapped = mapSocialCrawlStories(payload, username);
        console.info("Story provider lookup", {
          lookupId,
          httpStatus: response.status,
          status: mapped.response.ok ? mapped.response.status : mapped.response.error.code,
          storyCount: mapped.response.ok ? mapped.response.stories.length : 0,
          creditsUsed: providerCreditsUsed,
          hasMore: mapped.diagnostics.hasMore,
          dropped: mapped.diagnostics.dropped,
        });
        return mapped;
      }

      const code = mapError(response.status, payload);
      if (attempt < retries && (code === "RATE_LIMITED" || code === "UPSTREAM_UNAVAILABLE")) {
        await sleep(300 * (attempt + 1));
        continue;
      }
      return {
        response: { ok: false, error: { code, message: publicMessage(code) } },
        providerCreditsUsed,
        diagnostics: emptyDiagnostics(),
      };
    } catch (cause) {
      const code: StoryLookupErrorCode = cause instanceof Error && cause.name === "AbortError"
        ? "UPSTREAM_TIMEOUT"
        : "NETWORK_ERROR";
      if (attempt < retries) {
        await sleep(300 * (attempt + 1));
        continue;
      }
      return {
        response: { ok: false, error: { code, message: publicMessage(code) } },
        providerCreditsUsed: null,
        diagnostics: emptyDiagnostics(),
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    response: { ok: false, error: { code: "UPSTREAM_UNAVAILABLE", message: publicMessage("UPSTREAM_UNAVAILABLE") } },
    providerCreditsUsed: null,
    diagnostics: emptyDiagnostics(),
  };
}
