import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DatabaseClient } from "@/lib/db";
import {
  ORDER_COMPLETED,
  SUBSCRIPTION_ACTIVATED,
  SUBSCRIPTION_CANCELED,
  SUBSCRIPTION_PAST_DUE,
  SUBSCRIPTION_PAYMENT_SUCCEEDED,
  processWaffoWebhookEvent,
  type WaffoWebhookEvent,
} from "./webhook";

const ACCOUNT_ID = "11111111-2222-4333-8444-555555555555";

afterEach(() => vi.unstubAllEnvs());

function database(): DatabaseClient & { query: ReturnType<typeof vi.fn> } {
  return { query: vi.fn() } as unknown as DatabaseClient & { query: ReturnType<typeof vi.fn> };
}

function event(overrides: Partial<WaffoWebhookEvent> = {}): WaffoWebhookEvent {
  const { data: dataOverrides, ...eventOverrides } = overrides;
  return {
    id: "delivery-uuid",
    eventType: SUBSCRIPTION_ACTIVATED,
    storeId: "STO_test",
    data: {
      orderId: "order-id",
      merchantProvidedBuyerIdentity: ACCOUNT_ID,
      orderMetadata: { sku: "plus_monthly" },
      currentPeriodStart: "2026-09-01T12:00:00.000Z",
      currentPeriodEnd: "2026-10-01T12:00:00.000Z",
      ...dataOverrides,
    },
    ...eventOverrides,
  };
}

function fulfill(db: ReturnType<typeof database>, outcome = "fulfilled") {
  db.query.mockResolvedValue([{ outcome }]);
}

function atomicParams(db: ReturnType<typeof database>) {
  expect(String(db.query.mock.calls[0][0])).toContain("process_waffo_webhook_event");
  return db.query.mock.calls[0][1] as unknown[];
}

describe("processWaffoWebhookEvent — atomic reliability", () => {
  it("retries successfully after the first atomic fulfillment fails", async () => {
    const db = database();
    db.query
      .mockRejectedValueOnce(new Error("grant write failed"))
      .mockResolvedValueOnce([{ outcome: "fulfilled" }]);
    const delivery = event();

    await expect(processWaffoWebhookEvent(db, delivery)).rejects.toThrow("grant write failed");
    await expect(processWaffoWebhookEvent(db, delivery)).resolves.toEqual({ outcome: "fulfilled" });

    expect(db.query).toHaveBeenCalledTimes(2);
    expect(db.query.mock.calls[0][1]).toEqual(db.query.mock.calls[1][1]);
  });

  it("returns duplicate for an event already committed as processed", async () => {
    const db = database();
    fulfill(db, "duplicate");
    await expect(processWaffoWebhookEvent(db, event())).resolves.toEqual({ outcome: "duplicate" });
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  it("relies on the atomic database processor to serialize concurrent duplicates", async () => {
    const db = database();
    db.query
      .mockResolvedValueOnce([{ outcome: "fulfilled" }])
      .mockResolvedValueOnce([{ outcome: "duplicate" }]);
    const delivery = event();

    const outcomes = await Promise.all([
      processWaffoWebhookEvent(db, delivery),
      processWaffoWebhookEvent(db, delivery),
    ]);

    expect(outcomes).toEqual([{ outcome: "fulfilled" }, { outcome: "duplicate" }]);
  });
});

describe("processWaffoWebhookEvent — fulfillment mapping", () => {
  it("opens a monthly Plus subscription and grants its billing period", async () => {
    const db = database();
    fulfill(db);
    await processWaffoWebhookEvent(db, event());

    expect(atomicParams(db)).toEqual([
      "delivery-uuid", SUBSCRIPTION_ACTIVATED, "order-id", ACCOUNT_ID, "plus_monthly",
      "subscription", "plus", "monthly",
      "2026-09-01T12:00:00.000Z", "2026-10-01T12:00:00.000Z",
      "order-id:2026-09-01T12:00:00.000Z", null, null,
    ]);
  });

  it("grants only the first monthly slice for a yearly subscription", async () => {
    const db = database();
    fulfill(db);
    await processWaffoWebhookEvent(db, event({ data: {
      orderMetadata: { sku: "plus_yearly" },
      currentPeriodStart: "2026-01-31T12:58:55.224Z",
      currentPeriodEnd: "2027-01-31T12:58:55.224Z",
    } }));

    const params = atomicParams(db);
    expect(params[7]).toBe("yearly");
    expect(params[10]).toBe("order-id:2026-01-31");
  });

  it("maps Team Yearly to monthly 8,000-credit grants", async () => {
    const db = database();
    fulfill(db);
    await processWaffoWebhookEvent(db, event({ data: {
      orderMetadata: { sku: "team_yearly" },
      currentPeriodStart: "2026-01-17T12:00:00.000Z",
      currentPeriodEnd: "2027-01-17T12:00:00.000Z",
    } }));

    const params = atomicParams(db);
    expect(params[6]).toBe("team");
    expect(params[7]).toBe("yearly");
    expect(params[10]).toBe("order-id:2026-01-17");
  });

  it.each([
    ["credits_1000", "pack_1000"],
    ["credits_2500", "pack_2500"],
  ] as const)("grants %s from a completed order", async (sku, source) => {
    const db = database();
    fulfill(db);
    await processWaffoWebhookEvent(db, event({
      eventType: ORDER_COMPLETED,
      data: { orderMetadata: { sku } },
    }));
    const params = atomicParams(db);
    expect(params[5]).toBe("credit_pack");
    expect(params[11]).toBe(source);
  });

  it("atomically grants one Pass for a completed Pass order", async () => {
    const db = database();
    fulfill(db);
    await processWaffoWebhookEvent(db, event({
      eventType: ORDER_COMPLETED,
      data: { orderMetadata: { sku: "pass_1" } },
    }));
    const params = atomicParams(db);
    expect(params[4]).toBe("pass_1");
    expect(params[5]).toBe("one_time_pass");
    expect(params[2]).toBe("order-id");
  });

  it("maps a trusted completed test order to pass_1 after server-side order validation", async () => {
    vi.stubEnv("WAFFO_TEST_PASS_PRODUCT_ID", "PROD_test");
    const db = database();
    db.query
      .mockResolvedValueOnce([{ id: 7 }])
      .mockResolvedValueOnce([{ outcome: "fulfilled" }])
      .mockResolvedValueOnce([]);
    const result = await processWaffoWebhookEvent(db, event({
      eventType: ORDER_COMPLETED,
      data: {
        orderStatus: "completed",
        orderMerchantExternalId: `pass-test:${ACCOUNT_ID}:aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee`,
        currency: "CNY",
        chargedAmount: "1.00",
        orderMetadata: {
          sku: "pass_1",
          billingPurpose: "pass_test",
          testIntentId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
        },
      },
    }));
    expect(result).toEqual({ outcome: "fulfilled" });
    expect(String(db.query.mock.calls[0][0])).toContain("waffo_test_orders");
    expect(db.query.mock.calls[0][1]).toEqual([
      "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      `pass-test:${ACCOUNT_ID}:aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee`,
      ACCOUNT_ID, "PROD_test", "1.00", "CNY",
    ]);
    expect(String(db.query.mock.calls[1][0])).toContain("process_waffo_webhook_event");
    expect((db.query.mock.calls[1][1] as unknown[])[5]).toBe("one_time_pass");
    expect(String(db.query.mock.calls[2][0])).toContain("status = 'processed'");
  });

  it("does not grant when test metadata has no matching trusted server order", async () => {
    vi.stubEnv("WAFFO_TEST_PASS_PRODUCT_ID", "PROD_test");
    const db = database();
    db.query.mockResolvedValueOnce([]);
    await expect(processWaffoWebhookEvent(db, event({
      eventType: ORDER_COMPLETED,
      data: {
        orderMerchantExternalId: "pass-test:forged",
        currency: "CNY",
        amount: "1.00",
        orderMetadata: {
          sku: "pass_1",
          billingPurpose: "pass_test",
          testIntentId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
        },
      },
    }))).rejects.toThrow("WAFFO_PASS_TEST_ORDER_NOT_TRUSTED");
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  it("does not grant an unfinished test order", async () => {
    vi.stubEnv("WAFFO_TEST_PASS_PRODUCT_ID", "PROD_test");
    const db = database();
    await expect(processWaffoWebhookEvent(db, event({
      eventType: ORDER_COMPLETED,
      data: {
        orderStatus: "pending",
        orderMerchantExternalId: `pass-test:${ACCOUNT_ID}:aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee`,
        currency: "CNY",
        chargedAmount: "1.00",
        orderMetadata: {
          sku: "pass_1",
          billingPurpose: "pass_test",
          testIntentId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
        },
      },
    }))).rejects.toThrow("WAFFO_PASS_TEST_EVENT_INVALID");
    expect(db.query).not.toHaveBeenCalled();
  });

  it.each([
    [SUBSCRIPTION_CANCELED, "canceled"],
    [SUBSCRIPTION_PAST_DUE, "paused"],
  ] as const)("maps %s to an atomic status update", async (eventType, status) => {
    const db = database();
    fulfill(db);
    await processWaffoWebhookEvent(db, event({ eventType }));
    const params = atomicParams(db);
    expect(params[5]).toBe("status");
    expect(params[12]).toBe(status);
  });

  it("atomically records payment receipts as ignored without granting", async () => {
    const db = database();
    fulfill(db, "ignored");
    await expect(processWaffoWebhookEvent(db, event({
      eventType: SUBSCRIPTION_PAYMENT_SUCCEEDED,
    }))).resolves.toEqual({ outcome: "ignored" });
    expect(atomicParams(db)[5]).toBe("ignored");
  });

  it("returns unknown_sku without touching the database", async () => {
    const db = database();
    const result = await processWaffoWebhookEvent(db, event({
      data: { orderMetadata: { sku: "unknown" } },
    }));
    expect(result).toEqual({ outcome: "unknown_sku", detail: "unknown" });
    expect(db.query).not.toHaveBeenCalled();
  });
});

describe("Waffo webhook migrations", () => {
  const baseMigration = readFileSync(
    new URL("../../db/migrations/20260926000000_waffo_webhook.sql", import.meta.url), "utf8",
  );
  const atomicMigration = readFileSync(
    new URL("../../db/migrations/20261011160000_atomic_waffo_webhook.sql", import.meta.url), "utf8",
  );

  it("retains the unique provider + event ID ledger", () => {
    expect(baseMigration).toContain("unique (provider, external_event_id)");
    expect(baseMigration).toContain("status in ('received', 'processed', 'failed')");
  });

  it("locks retryable claims and treats only processed events as terminal", () => {
    expect(atomicMigration).toContain("for update");
    expect(atomicMigration).toContain("v_delivery_status = 'processed'");
    expect(atomicMigration).toContain("set status = 'received', processed_at = null");
  });

  it("fulfills and marks processed inside one PostgreSQL function call", () => {
    expect(atomicMigration).toContain("perform public.upsert_account_entitlement");
    expect(atomicMigration).toContain("perform public.create_monthly_credit_grant");
    expect(atomicMigration).toContain("perform public.create_credit_pack_grant");
    expect(atomicMigration).toContain("set status = 'processed', processed_at = now()");
  });

  it("binds grant inputs to the authoritative SKU mapping in PostgreSQL", () => {
    expect(atomicMigration).toContain("p_sku = 'credits_1000' and p_pack_source = 'pack_1000'");
    expect(atomicMigration).toContain("p_sku = 'credits_2500' and p_pack_source = 'pack_2500'");
    expect(atomicMigration).toContain(
      "p_sku = 'team_yearly' and p_plan = 'team' and p_billing_interval = 'yearly'",
    );
  });

  it("keeps Team at 8,000 credits and is additive", () => {
    const grantsMigration = readFileSync(
      new URL("../../db/migrations/20260925000000_freemium_entitlements_neon.sql", import.meta.url), "utf8",
    );
    expect(grantsMigration).toContain("when 'team' then 8000");
    expect(atomicMigration).not.toMatch(/^\s*(drop|truncate|delete)\s/im);
  });
});
