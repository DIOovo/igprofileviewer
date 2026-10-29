import { createHash } from "node:crypto";
import type { CommentSort } from "@/lib/types";
import type { CommentsLookupResponse } from "@/lib/types";
import type { CommentsPageData } from "./types";

type RedisReply<T> = { result: T };

export interface CommentsCache {
  get(key: string): Promise<CommentsPageData | null>;
  set(key: string, value: CommentsPageData, ttlSeconds: number): Promise<void>;
  acquireLock(key: string, token: string, ttlMs: number): Promise<boolean>;
  releaseLock(key: string, token: string): Promise<void>;
  getOperationResponse(key: string): Promise<CommentsLookupResponse | null>;
  setOperationResponse(key: string, value: CommentsLookupResponse, ttlSeconds: number): Promise<void>;
}

class RedisCommentsCache implements CommentsCache {
  constructor(private readonly baseUrl: string, private readonly token: string) {}

  private async command<T>(args: Array<string | number>): Promise<T> {
    const response = await fetch(this.baseUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Redis request failed: ${response.status}`);
    return ((await response.json()) as RedisReply<T>).result;
  }

  async get(key: string) {
    const value = await this.command<string | null>(["GET", key]);
    if (!value) return null;
    try {
      return JSON.parse(value) as CommentsPageData;
    } catch {
      return null;
    }
  }

  async set(key: string, value: CommentsPageData, ttlSeconds: number) {
    await this.command(["SET", key, JSON.stringify(value), "EX", ttlSeconds]);
  }

  async acquireLock(key: string, token: string, ttlMs: number) {
    return (await this.command<string | null>(["SET", key, token, "NX", "PX", ttlMs])) === "OK";
  }

  async releaseLock(key: string, token: string) {
    const script = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';
    await this.command(["EVAL", script, 1, key, token]);
  }

  async getOperationResponse(key: string) {
    const value = await this.command<string | null>(["GET", key]);
    if (!value) return null;
    try {
      return JSON.parse(value) as CommentsLookupResponse;
    } catch {
      return null;
    }
  }

  async setOperationResponse(key: string, value: CommentsLookupResponse, ttlSeconds: number) {
    await this.command(["SET", key, JSON.stringify(value), "EX", ttlSeconds]);
  }
}

export const COMMENTS_CACHE_TTL_SECONDS = 5 * 60;
export const COMMENTS_OPERATION_TTL_SECONDS = 20 * 60;

export function commentsCacheKey(shortcode: string, sort: CommentSort, cursor: string | null) {
  const pageKey = cursor
    ? createHash("sha256").update(cursor).digest("hex").slice(0, 32)
    : "first";
  return `instagram-post-comments:${shortcode}:${sort}:${pageKey}`;
}

export function commentsOperationCacheKey(accountId: string, operationId: string) {
  return `instagram-post-comments:operation:${accountId}:${operationId}`;
}

export function createCommentsCacheFromEnv(): CommentsCache | null {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return url && token ? new RedisCommentsCache(url, token) : null;
}
