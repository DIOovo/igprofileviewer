import type { ProfileResponse } from "../types";

export interface ProfileCache {
  get(key: string): Promise<ProfileResponse | null>;
  set(key: string, value: ProfileResponse, ttlSeconds: number): Promise<void>;
  acquireLock(key: string, token: string, ttlMs: number): Promise<boolean>;
  releaseLock(key: string, token: string): Promise<void>;
  increment(key: string, ttlSeconds: number): Promise<number>;
}

type RedisReply<T> = { result: T };

export class RedisRestCache implements ProfileCache {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  private async command<T>(args: Array<string | number>): Promise<T> {
    const response = await fetch(this.baseUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      cache: "no-store",
    });

    if (!response.ok) throw new Error(`Redis request failed: ${response.status}`);
    const body = (await response.json()) as RedisReply<T>;
    return body.result;
  }

  async get(key: string): Promise<ProfileResponse | null> {
    const value = await this.command<string | null>(["GET", key]);
    if (!value) return null;

    try {
      return JSON.parse(value) as ProfileResponse;
    } catch {
      return null;
    }
  }

  async set(key: string, value: ProfileResponse, ttlSeconds: number) {
    await this.command(["SET", key, JSON.stringify(value), "EX", ttlSeconds]);
  }

  async acquireLock(key: string, token: string, ttlMs: number) {
    const result = await this.command<string | null>([
      "SET",
      key,
      token,
      "NX",
      "PX",
      ttlMs,
    ]);
    return result === "OK";
  }

  async releaseLock(key: string, token: string) {
    const script =
      'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';
    await this.command(["EVAL", script, 1, key, token]);
  }

  async increment(key: string, ttlSeconds: number) {
    const script =
      'local current = redis.call("incr", KEYS[1]); if current == 1 then redis.call("expire", KEYS[1], ARGV[1]) end; return current';
    return this.command<number>(["EVAL", script, 1, key, ttlSeconds]);
  }
}

export function createProfileCacheFromEnv(): ProfileCache | null {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;

  return url && token ? new RedisRestCache(url, token) : null;
}

export const PROFILE_CACHE_TTL_SECONDS = 24 * 60 * 60;

export function profileCacheKey(username: string): string {
  return `instagram-profile:${username}`;
}

export function profileAboutCacheKey(username: string): string {
  return `instagram-profile-about:${username}`;
}
