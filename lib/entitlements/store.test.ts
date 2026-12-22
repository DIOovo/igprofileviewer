import { afterEach, describe, expect, it, vi } from "vitest";
import type { DatabaseClient } from "@/lib/db";
import { RedisEntitlementStore } from "./store";

afterEach(() => vi.unstubAllGlobals());

describe("server-side anonymous enforcement", () => {
  it("keeps all viewer reservations in the same free daily counter", async () => {
    const commands: unknown[][] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      commands.push(JSON.parse(String(init?.body)) as unknown[]);
      return new Response(JSON.stringify({ result: commands.length }), { status: 200 });
    }));
    const store = new RedisEntitlementStore(
      "https://redis.test",
      "token",
      {} as DatabaseClient,
      () => new Date("2026-10-02T12:00:00.000Z"),
    );

    // Routes identify the operation in usage_ledger; reserve intentionally has no viewer type.
    await store.reserve({ kind: "anonymous", identityHash: "shared", plan: "free" }, "00000000-0000-4000-8000-000000000001", 1);
    await store.reserve({ kind: "anonymous", identityHash: "shared", plan: "free" }, "00000000-0000-4000-8000-000000000002", 1);
    await store.reserve({ kind: "anonymous", identityHash: "shared", plan: "free" }, "00000000-0000-4000-8000-000000000003", 1);

    expect(commands).toHaveLength(3);
    expect(commands.every((command) => command.includes("free-daily:shared:2026-10-02"))).toBe(true);
  });

  it("uses an atomic daily counter keyed by server identity and resets at the next UTC day", async () => {
    const commands: unknown[][] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      commands.push(JSON.parse(String(init?.body)) as unknown[]);
      return new Response(JSON.stringify({ result: 1 }), { status: 200 });
    }));
    let now = new Date("2026-09-25T23:59:30.000Z");
    const store = new RedisEntitlementStore("https://redis.test", "token", {} as DatabaseClient, () => now);
    await store.reserve({ kind: "anonymous", identityHash: "hash-a", plan: "free" }, "00000000-0000-4000-8000-000000000001", 1);
    now = new Date("2026-09-26T00:00:01.000Z");
    await store.reserve({ kind: "anonymous", identityHash: "hash-a", plan: "free" }, "00000000-0000-4000-8000-000000000002", 1);

    expect(commands[0]).toContain("free-daily:hash-a:2026-09-25");
    expect(commands[0]).toContain(30);
    expect(commands[1]).toContain("free-daily:hash-a:2026-09-26");
    expect(commands[0]).toContain(3);
  });

  it("keeps the one-per-day Story quota separate from the standard three-per-day quota", async () => {
    const commands: unknown[][] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      commands.push(JSON.parse(String(init?.body)) as unknown[]);
      return new Response(JSON.stringify({ result: 1 }), { status: 200 });
    }));
    const store = new RedisEntitlementStore(
      "https://redis.test",
      "token",
      {} as DatabaseClient,
      () => new Date("2026-10-05T12:00:00.000Z"),
    );

    await store.reserve({ kind: "anonymous", identityHash: "same", plan: "free" }, "00000000-0000-4000-8000-000000000001", 1);
    await store.reserveStory({ kind: "anonymous", identityHash: "same", plan: "free" }, "00000000-0000-4000-8000-000000000002", 1);

    expect(commands[0]).toContain("free-daily:same:2026-10-05");
    expect(commands[0]).toContain(3);
    expect(commands[1]).toContain("free-story-daily:same:2026-10-05");
    expect(commands[1]).not.toContain(3);
  });

  it("shares the TikHub quota across paid and free lookups without bypassing guest limits", async () => {
    const commands: unknown[][] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      commands.push(JSON.parse(String(init?.body)) as unknown[]);
      return Response.json({ result: commands.length === 2 ? 0 : 1 });
    }));
    let now = new Date("2026-12-22T23:59:30Z");
    const store = new RedisEntitlementStore("https://redis.test", "token", {} as DatabaseClient, () => now);

    await expect(store.claimTikHubProfileAboutCall(10)).resolves.toBe(true);
    await expect(store.claimTikHubProfileAboutCall(10, 200, 25)).resolves.toBe(false);
    now = new Date("2026-12-23T00:00:00Z");
    await expect(store.claimTikHubProfileAboutCall(10, 200)).resolves.toBe(true);

    expect(commands[0].slice(2)).toEqual([1, "tikhub-profile-about-calls:2026-12-22", 30, 10]);
    expect(commands[1].slice(2)).toEqual([
      3, "viewer-free-provider-calls:2026-12-22", "chrome-profile-provider-calls:2026-12-22",
      "tikhub-profile-about-calls:2026-12-22", 30, 200, 25, 10,
    ]);
    expect(commands[2].slice(2)).toEqual([
      2, "viewer-free-provider-calls:2026-12-23", "tikhub-profile-about-calls:2026-12-23", 86400, 200, 10,
    ]);
    expect(commands[0][0]).toBe("EVAL");
  });

  it("reserves SandBase attempts atomically alongside guest and Chrome budgets", async () => {
    const commands: unknown[][] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      commands.push(JSON.parse(String(init?.body)) as unknown[]);
      return Response.json({ result: 1 });
    }));
    const store = new RedisEntitlementStore(
      "https://redis.test", "token", {} as DatabaseClient, () => new Date("2026-12-22T23:59:30Z"),
    );

    await expect(store.claimSandbaseProfileCall(10, 200, 25)).resolves.toBe(true);
    expect(commands[0][0]).toBe("EVAL");
    expect(commands[0].slice(2)).toEqual([
      3, "viewer-free-provider-calls:2026-12-22", "chrome-profile-provider-calls:2026-12-22",
      "sandbase-profile-calls:2026-12-22", 30, 200, 25, 10,
    ]);
  });

  it("stores only a hash for one-time Turnstile replay prevention", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({ result: "OK" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const store = new RedisEntitlementStore("https://redis.test", "token", {} as DatabaseClient);
    await expect(store.claimTurnstileToken("token-hash")).resolves.toBe(true);
    const command = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(command).toEqual(["SET", "turnstile-used:token-hash", "1", "NX", "EX", 600]);
  });

  it("atomically shares one daily comment preview across sorts and URLs for an account and IP", async () => {
    const commands: unknown[][] = [];
    const results = [1, 0, -1];
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      commands.push(JSON.parse(String(init?.body)) as unknown[]);
      return new Response(JSON.stringify({ result: results.shift() }), { status: 200 });
    }));
    const store = new RedisEntitlementStore(
      "https://redis.test",
      "token",
      {} as DatabaseClient,
      () => new Date("2026-10-31T12:00:00.000Z"),
    );

    await expect(store.claimCommentFreeAttempt("account-a", "ip-a", "request-a")).resolves.toMatchObject({ ok: true });
    await expect(store.claimCommentFreeAttempt("account-a", "ip-b", "request-b")).resolves.toEqual({ ok: false, reason: "account_limit" });
    await expect(store.claimCommentFreeAttempt("account-b", "ip-a", "request-c")).resolves.toEqual({ ok: false, reason: "ip_limit" });

    expect(commands[0]).toContain("comments-free-account:account-a:2026-10-31");
    expect(commands[0]).toContain("comments-free-ip:ip-a:2026-10-31");
    expect(commands[1]).toContain("comments-free-account:account-a:2026-10-31");
    expect(commands[1]).toContain("comments-free-ip:ip-b:2026-10-31");
    expect(commands[2]).toContain("comments-free-account:account-b:2026-10-31");
    expect(commands[2]).toContain("comments-free-ip:ip-a:2026-10-31");
    expect(String(commands[0][1])).toContain('if account then return 0');
    expect(String(commands[0][1])).toContain('if ip then return -1');
  });

  it("releases only the matching free comment attempt", async () => {
    const commands: unknown[][] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      commands.push(JSON.parse(String(init?.body)) as unknown[]);
      return new Response(JSON.stringify({ result: 1 }), { status: 200 });
    }));
    const store = new RedisEntitlementStore("https://redis.test", "token", {} as DatabaseClient);
    await store.releaseCommentFreeAttempt({
      accountKey: "comments-free-account:account-a:2026-10-31",
      ipKey: "comments-free-ip:ip-a:2026-10-31",
      requestId: "request-a",
    });
    expect(commands[0]).toEqual(expect.arrayContaining([
      "comments-free-account:account-a:2026-10-31",
      "comments-free-ip:ip-a:2026-10-31",
      "request-a",
    ]));
    expect(String(commands[0][1])).toContain('== ARGV[1]');
  });

  it("uses one atomic Redis script to keep concurrent free Provider calls within 100 per UTC day", async () => {
    let count = 0;
    const commands: unknown[][] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      const command = JSON.parse(String(init?.body)) as unknown[];
      commands.push(command);
      const result = count >= 100 ? 0 : ++count;
      return new Response(JSON.stringify({ result }), { status: 200 });
    }));
    const store = new RedisEntitlementStore(
      "https://redis.test",
      "token",
      {} as DatabaseClient,
      () => new Date("2026-10-31T23:59:30.000Z"),
    );
    const claims = await Promise.all(
      Array.from({ length: 101 }, () => store.claimCommentFreeProviderCall(100)),
    );
    expect(claims.filter(Boolean)).toHaveLength(100);
    expect(claims.at(-1)).toBe(false);
    expect(commands[0]).toContain("comments-free-provider-calls:2026-10-31");
    expect(commands[0]).toContain(100);
    expect(commands[0]).toContain(30);
    expect(String(commands[0][1])).toContain('current >= tonumber(ARGV[1])');
    expect(String(commands[0][1])).toContain('redis.call("incr", KEYS[1])');
  });
});
