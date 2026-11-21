import { execFile, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, it, vi } from "vitest";
import type { DatabaseClient } from "@/lib/db";
import { RedisEntitlementStore } from "@/lib/entitlements/store";
import { feedbackActor } from "./config";
import type { PrivateLookupFeedback } from "./types";

const redisBin = process.env.LOOKUP_FEEDBACK_REDIS_BIN;
const run = promisify(execFile);

it.skipIf(!redisBin)("keeps survey rewards single-use across concurrent claims, retries, and tools", async () => {
  const directory = await mkdtemp("/tmp/scan-survey-");
  const socket = join(directory, "redis.sock");
  const server = spawn(join(redisBin!, "redis-server"), [
    "--port", "0", "--unixsocket", socket, "--unixsocketperm", "700",
    "--save", "", "--appendonly", "no", "--dir", directory,
  ]);
  const closed = new Promise((resolve) => server.once("close", resolve));
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.once("exit", (code) => reject(new Error(`Redis exited with ${code}`)));
      server.stdout.on("data", (chunk) => {
        if (/ready to accept connections/i.test(String(chunk))) resolve();
      });
    });
    vi.stubEnv("LOOKUP_FEEDBACK_ENABLED", "true");
    vi.stubEnv("ENTITLEMENT_HASH_SECRET", "local-survey-key");
    vi.stubGlobal("fetch", async (_url: string, options: RequestInit) => {
      const command = (JSON.parse(String(options.body)) as (number | string)[]).map(String);
      const { stdout } = await run(join(redisBin!, "redis-cli"), ["-s", socket, "--json", ...command]);
      return Response.json({ result: JSON.parse(stdout) });
    });
    const now = () => new Date("2026-11-21T14:00:00Z");
    const store = new RedisEntitlementStore("https://redis.test", "fake", {} as DatabaseClient, now);
    const guest = feedbackActor("guest", "browser-a", "local-survey-key");
    const survey: PrivateLookupFeedback = {
      rating: 1, comment: "Save multiple clips",
      operation: "profile_lookup", outcome: "business_error", submittedAt: now().toISOString(),
    };
    const grants = await Promise.all(Array.from({ length: 6 }, () => store.grantLookupFeedback(guest, "lookup-a", survey, "network-a")));
    expect(grants.filter((status) => status === "granted")).toHaveLength(1);
    expect(await store.listLookupFeedback()).toEqual([survey]);
    const other = feedbackActor("guest", "browser-b", "local-survey-key");
    expect(await store.grantLookupFeedback(other, "lookup-a", survey, "network-b")).toBe("already_claimed");
    expect(await store.grantLookupFeedback(other, "lookup-b", { ...survey, rating: 5 }, "network-a")).toBe("network_limit");
    expect(await store.getChatgptFreeRemaining("browser-a", "network-a")).toBe(4);
    const attempts = await Promise.all(Array.from({ length: 8 }, (_, i) => store.claimChatgptFreeAttempt("browser-a", "network-a", `request-${i}`)));
    expect(attempts.filter((attempt) => attempt.ok)).toHaveLength(4);
    const bonus = attempts.find((attempt) => attempt.ok && attempt.reservation.feedbackBonusKey);
    if (!bonus?.ok) throw new Error("Bonus was not reserved");
    expect(await store.getChatgptFreeRemaining("browser-a", "network-a")).toBe(0);
    await store.releaseViewerFreeAttempt(bonus.reservation);
    await store.releaseViewerFreeAttempt(bonus.reservation);
    expect(await store.getChatgptFreeRemaining("browser-a", "network-a")).toBe(1);
    expect((await store.claimChatgptFreeAttempt("browser-a", "network-a", "retry")).ok).toBe(true);
    expect((await store.claimChatgptFreeAttempt("browser-a", "network-a", "extra")).ok).toBe(false);

    const account = feedbackActor("account", "account-a", "local-survey-key");
    expect(await store.grantLookupFeedback(account, "lookup-c", { ...survey, rating: 5 })).toBe("granted");
    expect((await store.claimViewerFreeAttempt("account-a", "network-a", "story", "regular-story")).ok).toBe(true);
    expect((await store.claimViewerFreeAttempt("account-a", "network-a", "profile", "regular-profile")).ok).toBe(true);
    const signedIn = await Promise.all([
      store.claimViewerFreeAttempt("account-a", "network-a", "story", "bonus-story"),
      store.claimViewerFreeAttempt("account-a", "network-a", "profile", "bonus-profile"),
    ]);
    expect(signedIn.filter((attempt) => attempt.ok)).toHaveLength(1);
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    server.kill();
    await closed;
    await rm(directory, { recursive: true, force: true });
  }
}, 15_000);
