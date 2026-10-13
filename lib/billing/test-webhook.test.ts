import { describe, expect, it } from "vitest";
import { processTestWebhookEvent } from "./test-webhook";
import type { DatabaseClient } from "@/lib/db";
import type { WaffoWebhookEvent } from "./webhook";

function mockDb(rows: Record<string, unknown>[][] = []): DatabaseClient & { calls: { text: string; params: unknown[] }[] } {
  const calls: { text: string; params: unknown[] }[] = [];
  let callIndex = 0;
  return {
    calls,
    async query<T extends Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
      calls.push({ text, params });
      return (rows[callIndex++] ?? []) as T[];
    },
  };
}

function testEvent(overrides: Partial<WaffoWebhookEvent> & { data?: Partial<WaffoWebhookEvent["data"]> } = {}): WaffoWebhookEvent {
  return {
    id: "evt_test_123",
    eventType: "order.completed",
    storeId: "store_test",
    ...overrides,
    data: {
      orderId: "ord_abc",
      orderMetadata: { test: "true", intentId: "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" },
      ...overrides.data,
    },
  } as WaffoWebhookEvent;
}

describe("processTestWebhookEvent", () => {
  it("records a test order when intentId matches a pending row", async () => {
    const db = mockDb([
      [{ id: 1, status: "processed" }],
    ]);
    const event = testEvent();

    const result = await processTestWebhookEvent(db, event);

    expect(result).toEqual({ outcome: "ignored", detail: "test_order_recorded" });
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0].text).toContain("status = 'pending'");
    expect(db.calls[0].params[0]).toBe("a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d");
  });

  it("returns test_duplicate when the order is already processed", async () => {
    const db = mockDb([
      [],
      [{ id: 1, status: "processed" }],
    ]);
    const event = testEvent();

    const result = await processTestWebhookEvent(db, event);

    expect(result).toEqual({ outcome: "ignored", detail: "test_duplicate" });
    expect(db.calls).toHaveLength(2);
  });

  it("returns test_no_matching_order when no row exists for the intentId", async () => {
    const db = mockDb([
      [],
      [],
    ]);
    const event = testEvent();

    const result = await processTestWebhookEvent(db, event);

    expect(result).toEqual({ outcome: "ignored", detail: "test_no_matching_order" });
  });

  it("returns test_missing_intent_id when metadata has no intentId", async () => {
    const db = mockDb();
    const event = testEvent({
      data: { orderMetadata: { test: "true" } },
    });

    const result = await processTestWebhookEvent(db, event);

    expect(result).toEqual({ outcome: "ignored", detail: "test_missing_intent_id" });
    expect(db.calls).toHaveLength(0);
  });

  it("returns test_missing_intent_id when metadata is undefined", async () => {
    const db = mockDb();
    const event = testEvent({
      data: { orderMetadata: undefined },
    });

    const result = await processTestWebhookEvent(db, event);

    expect(result).toEqual({ outcome: "ignored", detail: "test_missing_intent_id" });
  });

  it("never returns a fulfilled outcome — test events must not grant entitlements", async () => {
    const db = mockDb([[{ id: 1, status: "processed" }]]);
    const event = testEvent();

    const result = await processTestWebhookEvent(db, event);

    expect(result.outcome).toBe("ignored");
  });
});
