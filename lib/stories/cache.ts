import type { StoryLookupResponse } from "@/lib/types";

type RedisReply<T> = { result: T };

export interface StoryCache {
  get(key: string): Promise<StoryLookupResponse | null>;
  set(key: string, value: StoryLookupResponse, ttlSeconds: number): Promise<void>;
  acquireLock(key: string, token: string, ttlMs: number): Promise<boolean>;
  releaseLock(key: string, token: string): Promise<void>;
}

class RedisStoryCache implements StoryCache {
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
    try { return JSON.parse(value) as StoryLookupResponse; } catch { return null; }
  }

  async set(key: string, value: StoryLookupResponse, ttlSeconds: number) {
    await this.command(["SET", key, JSON.stringify(value), "EX", ttlSeconds]);
  }

  async acquireLock(key: string, token: string, ttlMs: number) {
    return (await this.command<string | null>(["SET", key, token, "NX", "PX", ttlMs])) === "OK";
  }

  async releaseLock(key: string, token: string) {
    const script = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';
    await this.command(["EVAL", script, 1, key, token]);
  }
}

export const ACTIVE_STORIES_CACHE_TTL_SECONDS = 120;
export const EMPTY_STORIES_CACHE_TTL_SECONDS = 60;

export function storiesCacheKey(username: string) {
  return `stories:${username}`;
}

export function createStoryCacheFromEnv(): StoryCache | null {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return url && token ? new RedisStoryCache(url, token) : null;
}
