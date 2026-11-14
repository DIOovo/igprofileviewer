import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { RedisEntitlementStore } from "@/lib/entitlements/store";
import type { DatabaseClient } from "@/lib/db";
// Explicitly enabled integration check: isolated random Redis keys, no provider requests.
it.skipIf(process.env.CHATGPT_REDIS_INTEGRATION !== "1")("real Redis atomically allows only three concurrent grants and releases each reservation once", async () => {
  process.loadEnvFile('.env.local');
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL!;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN!;
  const now = new Date(), day = now.toISOString().slice(0, 10);
  const id = `qa-${randomUUID()}`, ip = `qa-${randomUUID()}`, otherId = `qa-${randomUUID()}`;
  const requests = Array.from({ length: 12 }, () => randomUUID());
  const store = new RedisEntitlementStore(url, token, {} as DatabaseClient, () => now);
  const keys = [`gpt-three:visitor:${id}:${day}`, `gpt-three:visitor:${otherId}:${day}`, `gpt-three:ip:${ip}:${day}`, ...requests.map(r => `gpt-three:request:${r}`)];
  try {
    const results = await Promise.all(requests.map(r => store.claimChatgptFreeAttempt(id, ip, r)));
    const granted = results.filter(x => x.ok); expect(granted.length).toBe(3);
    expect(await store.getChatgptFreeRemaining(id, ip)).toBe(0);
    expect((await store.claimChatgptFreeAttempt(otherId, ip, randomUUID())).ok).toBe(false);
    const first = granted[0]; if (!first.ok) throw new Error('no grant');
    await store.releaseViewerFreeAttempt(first.reservation); expect(await store.getChatgptFreeRemaining(id, ip)).toBe(1);
    await store.releaseViewerFreeAttempt(first.reservation); expect(await store.getChatgptFreeRemaining(id, ip)).toBe(1);
    const nextDay = new RedisEntitlementStore(url, token, {} as DatabaseClient, () => new Date(now.getTime() + 86400_000));
    expect(await nextDay.getChatgptFreeRemaining(id, ip)).toBe(3);
  } finally {
    const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(['DEL', ...keys]) }); expect(r.ok).toBe(true);
  }
}, 30000);
