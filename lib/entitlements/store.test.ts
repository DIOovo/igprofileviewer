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
});
