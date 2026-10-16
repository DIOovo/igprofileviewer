import "server-only";

import { createDatabaseFromEnv, type DatabaseClient } from "@/lib/db";
import {
  commitOneTimePass,
  commitPaidReservation,
  insertUsage,
  releaseOneTimePass,
  prepareHighlightsPass,
  claimHighlightDetailPass,
  releasePaidReservation,
  reserveOneTimePass,
  reservePaidCredits,
} from "@/lib/db/entitlements";
import { PLAN_LIMITS } from "./plans";
import type {
  BillingIdentity,
  EntitlementStore,
  PassReserveResult,
  HighlightPassClaimResult,
  Reservation,
  ReserveResult,
  UsageEntry,
} from "./types";

type RedisReply<T> = { result: T };

export class RedisEntitlementStore implements EntitlementStore {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
    private readonly db: DatabaseClient,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private async redis<T>(args: Array<string | number>): Promise<T> {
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
    return ((await response.json()) as RedisReply<T>).result;
  }

  claimTurnstileToken(tokenHash: string): Promise<boolean> {
    return this.redis<string | null>([
      "SET",
      `turnstile-used:${tokenHash}`,
      "1",
      "NX",
      "EX",
      600,
    ]).then((value) => value === "OK");
  }

  incrementBaseRate(identityHash: string): Promise<number> {
    const minute = this.now().toISOString().slice(0, 16);
    const script =
      'local current = redis.call("incr", KEYS[1]); if current == 1 then redis.call("expire", KEYS[1], ARGV[1]) end; return current';
    return this.redis<number>([
      "EVAL",
      script,
      1,
      `profile-rate:all:${identityHash}:${minute}`,
      120,
    ]);
  }

  async reserve(
    identity: BillingIdentity,
    requestId: string,
    credits: number,
  ): Promise<ReserveResult> {
    if (identity.kind === "account") {
      return reservePaidCredits(this.db, identity.accountId, requestId, credits);
    }

    const now = this.now();
    const day = now.toISOString().slice(0, 10);
    const tomorrow = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1,
    );
    const ttl = Math.max(1, Math.ceil((tomorrow - now.getTime()) / 1_000));
    const counterKey = `free-daily:${identity.identityHash}:${day}`;
    const reservationKey = `free-reservation:${requestId}`;
    const script =
      'local current = tonumber(redis.call("get", KEYS[1]) or "0"); if current >= tonumber(ARGV[1]) then return 0 end; current = redis.call("incr", KEYS[1]); if current == 1 then redis.call("expire", KEYS[1], ARGV[2]) end; redis.call("set", KEYS[2], KEYS[1], "EX", ARGV[2]); return current';
    const count = await this.redis<number>([
      "EVAL",
      script,
      2,
      counterKey,
      reservationKey,
      PLAN_LIMITS.free.dailyLookups,
      ttl,
    ]);
    if (!count) return { ok: false, reason: "limit_reached" };
    return {
      ok: true,
      reservation: { id: `free:${requestId}`, credits, allocations: [] },
    };
  }

  async reserveStory(
    identity: BillingIdentity,
    requestId: string,
    credits: number,
  ): Promise<ReserveResult> {
    if (identity.kind === "account") {
      return reservePaidCredits(this.db, identity.accountId, requestId, credits);
    }

    const now = this.now();
    const day = now.toISOString().slice(0, 10);
    const tomorrow = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1,
    );
    const ttl = Math.max(1, Math.ceil((tomorrow - now.getTime()) / 1_000));
    const counterKey = `free-story-daily:${identity.identityHash}:${day}`;
    const reservationKey = `free-story-reservation:${requestId}`;
    const script =
      'local current = tonumber(redis.call("get", KEYS[1]) or "0"); if current >= 1 then return 0 end; current = redis.call("incr", KEYS[1]); if current == 1 then redis.call("expire", KEYS[1], ARGV[1]) end; redis.call("set", KEYS[2], KEYS[1], "EX", ARGV[1]); return current';
    const count = await this.redis<number>([
      "EVAL",
      script,
      2,
      counterKey,
      reservationKey,
      ttl,
    ]);
    if (!count) return { ok: false, reason: "limit_reached" };
    return {
      ok: true,
      reservation: { id: `free-story:${requestId}`, credits, allocations: [] },
    };
  }

  reservePass(
    accountId: string,
    operationId: string,
    operation: UsageEntry["operation"],
    requestFingerprint: string,
  ): Promise<PassReserveResult> {
    return reserveOneTimePass(
      this.db,
      accountId,
      operationId,
      operation,
      requestFingerprint,
    );
  }

  prepareHighlightsPass(
    reservation: Reservation,
    allowedFingerprints: string[],
  ): Promise<void> {
    return prepareHighlightsPass(this.db, reservation, allowedFingerprints);
  }

  claimHighlightPass(
    accountId: string,
    operationId: string,
    listFingerprint: string,
    highlightFingerprint: string,
  ): Promise<HighlightPassClaimResult> {
    return claimHighlightDetailPass(
      this.db,
      accountId,
      operationId,
      listFingerprint,
      highlightFingerprint,
    );
  }

  async commit(reservation: Reservation): Promise<void> {
    if (reservation.paymentMethod === "pass") {
      await commitOneTimePass(this.db, reservation);
      return;
    }
    if (reservation.id.startsWith("free-story:")) {
      await this.redis(["DEL", `free-story-reservation:${reservation.id.slice(11)}`]);
      return;
    }
    if (reservation.id.startsWith("free:")) {
      await this.redis(["DEL", `free-reservation:${reservation.id.slice(5)}`]);
      return;
    }
    await commitPaidReservation(this.db, reservation);
  }

  async release(reservation: Reservation): Promise<void> {
    if (reservation.paymentMethod === "pass") {
      await releaseOneTimePass(this.db, reservation);
      return;
    }
    if (reservation.id.startsWith("free-story:")) {
      const key = `free-story-reservation:${reservation.id.slice(11)}`;
      const script =
        'local counter = redis.call("get", KEYS[1]); if not counter then return 0 end; redis.call("del", KEYS[1]); local current = tonumber(redis.call("get", counter) or "0"); if current > 0 then redis.call("decr", counter) end; return 1';
      await this.redis(["EVAL", script, 1, key]);
      return;
    }
    if (reservation.id.startsWith("free:")) {
      const key = `free-reservation:${reservation.id.slice(5)}`;
      const script =
        'local counter = redis.call("get", KEYS[1]); if not counter then return 0 end; redis.call("del", KEYS[1]); local current = tonumber(redis.call("get", counter) or "0"); if current > 0 then redis.call("decr", counter) end; return 1';
      await this.redis(["EVAL", script, 1, key]);
      return;
    }
    await releasePaidReservation(this.db, reservation);
  }

  async recordUsage(entry: UsageEntry): Promise<void> {
    await insertUsage(this.db, entry);
  }
}

export function createEntitlementStoreFromEnv(): EntitlementStore | null {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const redisToken =
    process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  const db = createDatabaseFromEnv();
  if (!redisUrl || !redisToken || !db) return null;
  return new RedisEntitlementStore(redisUrl, redisToken, db);
}
