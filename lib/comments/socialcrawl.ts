import { randomUUID } from "node:crypto";
import type {
  CommentSort,
  CommentsLookupErrorCode,
  InstagramPostComment,
} from "@/lib/types";
import type { CommentsProviderResult } from "./types";

const ENDPOINT = "https://www.socialcrawl.dev/v1/instagram/post/comments";
const DEFAULT_TIMEOUT_MS = 15_000;

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

function booleanValue(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function errorType(payload: unknown): string {
  return isRecord(payload) && isRecord(payload.error)
    ? stringValue(payload.error.type)?.toUpperCase() ?? ""
    : "";
}

function mapError(status: number, payload: unknown): CommentsLookupErrorCode {
  const type = errorType(payload);
  if (type.includes("DELETED")) return "DELETED";
  if (status >= 500 || type === "SERVICE_UNAVAILABLE") return "UPSTREAM_UNAVAILABLE";
  if (status === 408 || type.includes("TIMEOUT")) return "UPSTREAM_TIMEOUT";
  if (status === 429 || type === "RATE_LIMITED" || type === "CONCURRENCY_LIMIT") return "RATE_LIMITED";
  if (status === 402 || type === "INSUFFICIENT_CREDITS") return "INSUFFICIENT_CREDITS";
  if (status === 401 || (status === 403 && type === "INVALID_AUTH")) return "CONFIGURATION_ERROR";
  if (type.includes("PRIVATE") || type.includes("UNAVAILABLE")) return "PRIVATE_OR_UNAVAILABLE";
  if (status === 404 || type.includes("NOT_FOUND")) return "NOT_FOUND";
  return "UPSTREAM_ERROR";
}

function mapComment(value: unknown): InstagramPostComment | null {
  if (!isRecord(value)) return null;
  const comment = isRecord(value.comment) ? value.comment : value;
  const author = isRecord(comment.author) ? comment.author : {};
  const engagement = isRecord(comment.engagement) ? comment.engagement : {};
  const flags = isRecord(comment.flags) ? comment.flags : {};
  const id = stringValue(comment.id);
  const text = stringValue(comment.text);
  const username = stringValue(author.username);
  if (!id || !text || !username) return null;

  return {
    id,
    text,
    url: stringValue(comment.url),
    author: {
      username,
      displayName: stringValue(author.display_name),
      avatarUrl: stringValue(author.avatar_url),
      verified: booleanValue(author.verified),
    },
    publishedAt: stringValue(comment.published_at),
    likeCount: numberValue(engagement.likes),
    replyCount: numberValue(engagement.replies),
    likedByCreator: booleanValue(flags.liked_by_creator),
  };
}

export function mapSocialCrawlComments(
  payload: unknown,
  postUrl: string,
  sort: CommentSort,
): CommentsProviderResult {
  const creditsUsed = isRecord(payload) ? numberValue(payload.credits_used) : null;
  if (!isRecord(payload) || payload.success !== true || !isRecord(payload.data) || !Array.isArray(payload.data.items)) {
    return {
      ok: false,
      error: { code: "UPSTREAM_ERROR", message: "Comment data was incomplete." },
      providerCreditsUsed: creditsUsed,
    };
  }

  const comments = payload.data.items
    .map(mapComment)
    .filter((comment): comment is InstagramPostComment => comment !== null);
  if (payload.data.items.length > 0 && comments.length === 0) {
    return {
      ok: false,
      error: { code: "UPSTREAM_ERROR", message: "Comment data was incomplete." },
      providerCreditsUsed: creditsUsed,
    };
  }

  const pagination = isRecord(payload.pagination) ? payload.pagination : {};
  const nextCursor = stringValue(payload.data.next_cursor) ?? stringValue(pagination.next_cursor);
  const hasMore = pagination.has_more === true && Boolean(nextCursor);
  return {
    ok: true,
    page: {
      postUrl,
      sort,
      comments,
      total: numberValue(payload.data.total),
      nextCursor: hasMore ? nextCursor : null,
      hasMore,
    },
    providerCreditsUsed: creditsUsed,
  };
}

export async function fetchSocialCrawlComments(
  postUrl: string,
  sort: CommentSort,
  cursor: string | null,
  lookupId: string,
  options: {
    apiKey?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    maxRetries?: number;
    sleep?: (milliseconds: number) => Promise<void>;
  } = {},
): Promise<CommentsProviderResult> {
  const apiKey = options.apiKey ?? process.env.SOCIALCRAWL_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      error: { code: "CONFIGURATION_ERROR", message: "Comment lookup is not configured." },
      providerCreditsUsed: 0,
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const retries = options.maxRetries ?? 1;
  const idempotencyKey = randomUUID();
  const url = new URL(ENDPOINT);
  url.searchParams.set("url", postUrl);
  url.searchParams.set("sort", sort);
  url.searchParams.set("scan_pages", "1");
  url.searchParams.set("judgments", "off");
  url.searchParams.set("max_credits", "5");
  url.searchParams.set("safe_url", "true");
  if (cursor) url.searchParams.set("cursor", cursor);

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
      const creditsUsed = isRecord(payload) ? numberValue(payload.credits_used) : null;
      console.info("SocialCrawl comments request", {
        lookupId,
        httpStatus: response.status,
        providerRequestId: isRecord(payload) ? stringValue(payload.request_id) : null,
        creditsUsed,
        retryCount: attempt,
      });
      if (response.ok) return mapSocialCrawlComments(payload, postUrl, sort);

      const code = mapError(response.status, payload);
      if (attempt < retries && ["RATE_LIMITED", "UPSTREAM_UNAVAILABLE"].includes(code)) {
        await sleep(300 * (attempt + 1));
        continue;
      }
      return {
        ok: false,
        error: {
          code,
          message: code === "PRIVATE_OR_UNAVAILABLE"
            ? "Comments for this private or unavailable post cannot be loaded."
            : code === "NOT_FOUND" || code === "DELETED"
              ? "This Instagram post is no longer available."
              : "Comments are temporarily unavailable.",
        },
        providerCreditsUsed: creditsUsed,
      };
    } catch (cause) {
      const code: CommentsLookupErrorCode = cause instanceof Error && cause.name === "AbortError"
        ? "UPSTREAM_TIMEOUT"
        : "NETWORK_ERROR";
      // An ambiguous transport failure may have reached the billed upstream.
      // Do not retry it automatically; the user can safely retry the same operation.
      return {
        ok: false,
        error: { code, message: "Comments are temporarily unavailable." },
        providerCreditsUsed: null,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    ok: false,
    error: { code: "UPSTREAM_UNAVAILABLE", message: "Comments are temporarily unavailable." },
    providerCreditsUsed: null,
  };
}
