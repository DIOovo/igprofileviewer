import type { FreeLookupTool } from "./types";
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
  CommentFreeAttemptReservation,
  CommentFreeAttemptResult,
  EntitlementStore,
  PassReserveResult,
  HighlightPassClaimResult,
  Reservation,
  ReserveResult,
  UsageEntry,
  ViewerFreeAttemptReservation,
  ViewerFreeAttemptResult,
} from "./types";
import type { ViewerTool } from "@/lib/types";
import { feedbackActor, feedbackSecret } from "@/lib/feedback/config";
import type { PrivateLookupFeedback } from "@/lib/feedback/types";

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

  private utcDayWindow() {
    const now = this.now();
    const day = now.toISOString().slice(0, 10);
    const tomorrow = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1,
    );
    return {
      day,
      ttl: Math.max(1, Math.ceil((tomorrow - now.getTime()) / 1_000)),
    };
  }

  async grantLookupFeedback(actor: string, lookupId: string, feedback: PrivateLookupFeedback, guestIpHash?: string) {
    const { day, ttl } = this.utcDayWindow();
    const script = `
      if redis.call("exists", KEYS[1], KEYS[5]) > 0 then return "already_claimed" end
      if ARGV[3] == "1" and redis.call("exists", KEYS[4]) == 1 then return "network_limit" end
      redis.call("lpush", KEYS[3], ARGV[1])
      redis.call("ltrim", KEYS[3], 0, 499)
      redis.call("set", KEYS[1], "1")
      redis.call("set", KEYS[5], "1", "EX", 86400)
      redis.call("set", KEYS[2], "available", "EX", ARGV[2])
      if ARGV[3] == "1" then redis.call("set", KEYS[4], "1", "EX", ARGV[2]) end
      return "granted"
    `;
    return this.redis<"granted" | "already_claimed" | "network_limit">([
      "EVAL", script, 5, `lookup-feedback:claimed:${actor}`, `lookup-feedback:bonus:${actor}:${day}`,
      "lookup-feedback:inbox", `lookup-feedback:guest-network:${guestIpHash ?? "unused"}:${day}`,
      `lookup-feedback:lookup:${lookupId}`,
      JSON.stringify(feedback), ttl, guestIpHash ? "1" : "0",
    ]);
  }

  async listLookupFeedback(): Promise<PrivateLookupFeedback[]> {
    const rows = await this.redis<string[]>(["LRANGE", "lookup-feedback:inbox", 0, 199]);
    return rows.map((row) => JSON.parse(row) as PrivateLookupFeedback);
  }

  private async reserveLookupFeedbackBonus(
    kind: "account" | "guest", id: string, tool: ViewerTool, requestId: string,
  ): Promise<ViewerFreeAttemptReservation | null> {
    const secret = feedbackSecret();
    if (!secret) return null;
    const { day, ttl } = this.utcDayWindow();
    const key = `lookup-feedback:bonus:${feedbackActor(kind, id, secret)}:${day}`;
    const script = 'if redis.call("get", KEYS[1]) ~= "available" then return 0 end; redis.call("set", KEYS[1], ARGV[1], "EX", ARGV[2]); return 1';
    // The bonus is optional. A Redis error here must preserve the original limit response.
    const claimed = await this.redis<number>(["EVAL", script, 1, key, requestId, ttl]).catch(() => 0);
    return claimed === 1 ? { accountKey: "", ipKey: "", requestId, tool, feedbackBonusKey: key } : null;
  }

  async claimCommentFreeAttempt(
    accountId: string,
    identityHash: string,
    requestId: string,
  ): Promise<CommentFreeAttemptResult> {
    const { day, ttl } = this.utcDayWindow();
    const accountKey = `comments-free-account:${accountId}:${day}`;
    const ipKey = `comments-free-ip:${identityHash}:${day}`;
    const script =
      'local account = redis.call("get", KEYS[1]); local ip = redis.call("get", KEYS[2]); if account == ARGV[1] or ip == ARGV[1] then return -2 end; if account then return 0 end; if ip then return -1 end; redis.call("set", KEYS[1], ARGV[1], "EX", ARGV[2]); redis.call("set", KEYS[2], ARGV[1], "EX", ARGV[2]); return 1';
    const result = await this.redis<number>([
      "EVAL",
      script,
      2,
      accountKey,
      ipKey,
      requestId,
      ttl,
    ]);
    if (result === 1) {
      return { ok: true, reservation: { accountKey, ipKey, requestId } };
    }
    return {
      ok: false,
      reason: result === -2 ? "in_progress" : result === -1 ? "ip_limit" : "account_limit",
    };
  }

  async releaseCommentFreeAttempt(reservation: CommentFreeAttemptReservation): Promise<void> {
    const script =
      'if redis.call("get", KEYS[1]) == ARGV[1] then redis.call("del", KEYS[1]) end; if redis.call("get", KEYS[2]) == ARGV[1] then redis.call("del", KEYS[2]) end; return 1';
    await this.redis([
      "EVAL",
      script,
      2,
      reservation.accountKey,
      reservation.ipKey,
      reservation.requestId,
    ]);
  }

  async claimCommentFreeProviderCall(limit: number): Promise<boolean> {
    const { day, ttl } = this.utcDayWindow();
    const script =
      'local current = tonumber(redis.call("get", KEYS[1]) or "0"); if current >= tonumber(ARGV[1]) then return 0 end; current = redis.call("incr", KEYS[1]); if current == 1 then redis.call("expire", KEYS[1], ARGV[2]) end; return current';
    const count = await this.redis<number>([
      "EVAL",
      script,
      1,
      `comments-free-provider-calls:${day}`,
      limit,
      ttl,
    ]);
    return count > 0;
  }

  async claimChatgptFreeAttempt(identityHash: string, ipHash: string, requestId: string, limit: 1 | 3 = 3): Promise<ViewerFreeAttemptResult> {
    const { day, ttl } = this.utcDayWindow();
    const accountKey = `gpt-three:visitor:${identityHash}:${day}`;
    const ipKey = `gpt-three:ip:${ipHash}:${day}`;
    const campaignReservationKey = `gpt-three:request:${requestId}`;
    const script = `
      if redis.call("exists", KEYS[3]) == 1 then return -2 end
      local visitor = tonumber(redis.call("get", KEYS[1]) or "0")
      local network = tonumber(redis.call("get", KEYS[2]) or "0")
      local limit = tonumber(ARGV[3])
      if visitor >= limit then return 0 end
      if network >= limit then return -1 end
      for i = 1, 2 do
        redis.call("incr", KEYS[i])
        redis.call("expire", KEYS[i], ARGV[1])
      end
      redis.call("set", KEYS[3], ARGV[2], "EX", ARGV[1])
      return 1
    `;
    const result = await this.redis<number>(["EVAL", script, 3, accountKey, ipKey, campaignReservationKey, ttl, requestId, limit]);
    if (limit === 3 && (result === 0 || result === -1)) {
      const bonus = await this.reserveLookupFeedbackBonus("guest", identityHash, "profile", requestId);
      if (bonus) return { ok: true, reservation: bonus };
    }
    return result === 1 ? { ok: true, reservation: { accountKey, ipKey, requestId, tool: "profile", campaignReservationKey } } : { ok: false, reason: result === -2 ? "in_progress" : result === -1 ? "ip_limit" : "account_limit" };
  }

  async getChatgptFreeRemaining(identityHash: string, ipHash: string, limit: 1 | 3 = 3): Promise<number> {
    const { day } = this.utcDayWindow();
    const secret = limit === 3 ? feedbackSecret() : null;
    const keys = [`gpt-three:visitor:${identityHash}:${day}`, `gpt-three:ip:${ipHash}:${day}`];
    if (secret) keys.push(`lookup-feedback:bonus:${feedbackActor("guest", identityHash, secret)}:${day}`);
    const [visitorCount, networkCount, bonus] = await this.redis<(string | null)[]>(["MGET", ...keys]);
    return Math.max(0, limit - Math.max(Number(visitorCount ?? 0), Number(networkCount ?? 0))) + (bonus === "available" ? 1 : 0);
  }

  async claimViewerFreeAttempt(
    accountId: string,
    identityHash: string,
    tool: FreeLookupTool,
    requestId: string,
  ): Promise<ViewerFreeAttemptResult> {
    const { day, ttl } = this.utcDayWindow();
    const accountKey = `viewer-free-account:${accountId}:${tool}:${day}`;
    const ipKey = `viewer-free-ip:${identityHash}:${tool}:${day}`;
    const pendingKeys: [string, string] | undefined = tool === "profile"
      ? [`${accountKey}:pending`, `${ipKey}:pending`]
      : undefined;
    const keys = [accountKey, ipKey, ...(pendingKeys ?? [])];
    const script = `
      local account = redis.call("get", KEYS[1])
      local ip = redis.call("get", KEYS[2])
      if account == ARGV[1] or ip == ARGV[1] then return -2 end
      if #KEYS == 4 then
        if account and account == redis.call("get", KEYS[3]) then return -2 end
        if ip and ip == redis.call("get", KEYS[4]) then return -2 end
      end
      if account then return 0 end
      if ip then return -1 end
      redis.call("set", KEYS[1], ARGV[1], "EX", ARGV[2])
      redis.call("set", KEYS[2], ARGV[1], "EX", ARGV[2])
      if #KEYS == 4 then
        redis.call("set", KEYS[3], ARGV[1], "EX", ARGV[3])
        redis.call("set", KEYS[4], ARGV[1], "EX", ARGV[3])
      end
      return 1
    `;
    const result = await this.redis<number>([
      "EVAL",
      script,
      keys.length,
      ...keys,
      requestId,
      ttl,
      Math.min(ttl, 120),
    ]);
    if (result === 1) {
      return { ok: true, reservation: { accountKey, ipKey, requestId, tool, pendingKeys } };
    }
    if (tool !== "tagged" && (result === 0 || result === -1)) {
      const bonus = await this.reserveLookupFeedbackBonus("account", accountId, tool, requestId);
      if (bonus) return { ok: true, reservation: bonus };
    }
    return {
      ok: false,
      reason: result === -2 ? "in_progress" : result === -1 ? "ip_limit" : "account_limit",
    };
  }

  async finishViewerFreeAttempt(reservation: ViewerFreeAttemptReservation): Promise<void> {
    if (!reservation.pendingKeys) return;
    const script = `
      for _, key in ipairs(KEYS) do
        if redis.call("get", key) == ARGV[1] then redis.call("del", key) end
      end
      return 1
    `;
    await this.redis(["EVAL", script, 2, ...reservation.pendingKeys, reservation.requestId]);
  }

  async releaseViewerFreeAttempt(reservation: ViewerFreeAttemptReservation): Promise<void> {
    if (reservation.feedbackBonusKey) {
      const script = 'if redis.call("get", KEYS[1]) == ARGV[1] then redis.call("set", KEYS[1], "available", "KEEPTTL") end; return 1';
      await this.redis(["EVAL", script, 1, reservation.feedbackBonusKey, reservation.requestId]);
      return;
    }
    if (reservation.campaignReservationKey) {
      const script = 'if redis.call("get",KEYS[3]) ~= ARGV[1] then return 0 end; redis.call("del",KEYS[3]); for i=1,2 do if tonumber(redis.call("get",KEYS[i]) or "0")>0 then redis.call("decr",KEYS[i]) end end; return 1';
      await this.redis(["EVAL", script, 3, reservation.accountKey, reservation.ipKey, reservation.campaignReservationKey, reservation.requestId]);
      return;
    }
    const script =
      'if redis.call("get", KEYS[1]) == ARGV[1] then redis.call("del", KEYS[1]) end; if redis.call("get", KEYS[2]) == ARGV[1] then redis.call("del", KEYS[2]) end; return 1';
    await this.redis([
      "EVAL",
      script,
      2,
      reservation.accountKey,
      reservation.ipKey,
      reservation.requestId,
    ]);
  }

  claimViewerFreeProviderCall(limit: number, chromeProfileLimit?: number): Promise<boolean> {
    return this.claimDailyViewerProviderCall(limit, chromeProfileLimit);
  }

  claimTikHubProfileAboutCall(dailyLimit: number, viewerLimit?: number, chromeProfileLimit?: number): Promise<boolean> {
    return this.claimDailyViewerProviderCall(viewerLimit, chromeProfileLimit, {
      counter: "tikhub-profile-about-calls",
      limit: dailyLimit,
    });
  }

  claimSandbaseProfileCall(dailyLimit: number, viewerLimit?: number, chromeProfileLimit?: number): Promise<boolean> {
    return this.claimDailyViewerProviderCall(viewerLimit, chromeProfileLimit, {
      counter: "sandbase-profile-calls",
      limit: dailyLimit,
    });
  }

  claimSandbaseStoriesCall(dailyLimit: number, viewerLimit?: number): Promise<boolean> {
    return this.claimDailyViewerProviderCall(viewerLimit, undefined, {
      counter: "sandbase-stories-calls",
      limit: dailyLimit,
    });
  }

  claimSandbaseTaggedCall(dailyLimit: number, viewerLimit: number): Promise<boolean> {
    return this.claimDailyViewerProviderCall(viewerLimit, undefined, {
      counter: "sandbase-tagged-calls",
      limit: dailyLimit,
    });
  }

  private async claimDailyViewerProviderCall(
    viewerLimit?: number,
    chromeProfileLimit?: number,
    provider?: { counter: string; limit: number },
  ): Promise<boolean> {
    const { day, ttl } = this.utcDayWindow();
    const keys: string[] = [];
    const limits: number[] = [];
    if (viewerLimit !== undefined) {
      keys.push(`viewer-free-provider-calls:${day}`);
      limits.push(viewerLimit);
    }
    if (chromeProfileLimit !== undefined) {
      keys.push(`chrome-profile-provider-calls:${day}`);
      limits.push(chromeProfileLimit);
    }
    if (provider) {
      keys.push(`${provider.counter}:${day}`);
      limits.push(provider.limit);
    }
    const script = `
      for i, key in ipairs(KEYS) do
        if tonumber(redis.call("get", key) or "0") >= tonumber(ARGV[i + 1]) then return 0 end
      end
      for _, key in ipairs(KEYS) do
        if redis.call("incr", key) == 1 then redis.call("expire", key, ARGV[1]) end
      end
      return 1
    `;
    const count = await this.redis<number>([
      "EVAL",
      script,
      keys.length,
      ...keys,
      ttl,
      ...limits,
    ]);
    return count > 0;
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

export function createEntitlementStoreFromEnv(): RedisEntitlementStore | null {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const redisToken =
    process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  const db = createDatabaseFromEnv();
  if (!redisUrl || !redisToken || !db) return null;
  return new RedisEntitlementStore(redisUrl, redisToken, db);
}
