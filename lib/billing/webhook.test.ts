import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { DatabaseClient } from "@/lib/db";
import {
  ORDER_COMPLETED,
  SUBSCRIPTION_ACTIVATED,
  SUBSCRIPTION_CANCELED,
  SUBSCRIPTION_PAST_DUE,
  SUBSCRIPTION_PAYMENT_SUCCEEDED,
  SUBSCRIPTION_RENEWED,
  processWaffoWebhookEvent,
  type WaffoWebhookEvent,
} from "./webhook";

const ACCOUNT_ID = "11111111-2222-3333-4444-555555555555";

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
      currentPeriodStart: "2026-09-01",
      currentPeriodEnd: "2026-10-01",
      ...dataOverrides,
    },
    ...eventOverrides,
  };
}

/** Claim succeeds (call 0), then the account resolves (call 1). Later calls return []. */
function linkAccount(db: ReturnType<typeof database>) {
  db.query.mockResolvedValueOnce([{ id: 1 }]).mockResolvedValueOnce([{ id: ACCOUNT_ID }]);
}

describe("processWaffoWebhookEvent — idempotency", () => {
  it("treats a redelivered event as a duplicate and performs no fulfillment", async () => {
    const db = database();
    db.query.mockResolvedValue([]); // claim returns no row
    const result = await processWaffoWebhookEvent(db, event());
    expect(result.outcome).toBe("duplicate");
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(db.query.mock.calls[0][0]).toContain("billing_webhook_events");
    expect(db.query.mock.calls[0][0]).toContain("on conflict (provider, external_event_id)");
  });

  it("claims the delivery keyed by provider and event id", async () => {
    const db = database();
    linkAccount(db);
    await processWaffoWebhookEvent(db, event());
    expect(db.query.mock.calls[0][1]).toEqual([
      "delivery-uuid",
      SUBSCRIPTION_ACTIVATED,
      "order-id",
      "order-id",
    ]);
  });

  it("does not grant when buyer identity cannot be resolved to an app user", async () => {
    const db = database();
    db.query.mockResolvedValueOnce([{ id: 1 }]).mockResolvedValueOnce([]);
    const result = await processWaffoWebhookEvent(db, event());
    expect(result.outcome).toBe("missing_identity");
    expect(db.query).toHaveBeenCalledTimes(2);
    expect(db.query.mock.calls[1][0]).toContain("from public.app_users");
  });

  it("rejects a non-UUID buyer identity without querying users", async () => {
    const db = database();
    db.query.mockResolvedValueOnce([{ id: 1 }]);
    const result = await processWaffoWebhookEvent(
      db,
      event({ data: { merchantProvidedBuyerIdentity: "not-a-uuid" } }),
    );
    expect(result.outcome).toBe("missing_identity");
    expect(db.query).toHaveBeenCalledTimes(1);
  });
});

describe("processWaffoWebhookEvent — subscription fulfilment", () => {
  it("upserts an active plus entitlement and grants monthly credits", async () => {
    const db = database();
    linkAccount(db);
    const result = await processWaffoWebhookEvent(db, event());

    expect(result.outcome).toBe("fulfilled");
    expect(db.query.mock.calls[2][0]).toContain("upsert_account_entitlement");
    expect(db.query.mock.calls[2][1]).toEqual([
      ACCOUNT_ID,
      "plus",
      "2026-09-01",
      "2026-10-01",
      "order-id",
    ]);
    expect(db.query.mock.calls[3][0]).toContain("create_monthly_credit_grant");
    expect(db.query.mock.calls[3][1]).toEqual([
      ACCOUNT_ID,
      "plus",
      "2026-09-01",
      "2026-10-01",
      "order-id:2026-09-01",
    ]);
  });

  it("maps pro to a pro entitlement and monthly grant", async () => {
    const db = database();
    linkAccount(db);
    await processWaffoWebhookEvent(
      db,
      event({ data: { orderMetadata: { sku: "pro_monthly" } } }),
    );
    expect(db.query.mock.calls[2][1][1]).toBe("pro");
    expect(db.query.mock.calls[3][1][1]).toBe("pro");
  });

  it("maps team to a team entitlement and monthly grant", async () => {
    const db = database();
    linkAccount(db);
    await processWaffoWebhookEvent(
      db,
      event({ data: { orderMetadata: { sku: "team_monthly" } } }),
    );
    expect(db.query.mock.calls[2][1][1]).toBe("team");
    expect(db.query.mock.calls[3][1][1]).toBe("team");
  });

  it("grants only a one-month slice for a yearly plan", async () => {
    const db = database();
    linkAccount(db);
    await processWaffoWebhookEvent(
      db,
      event({
        data: {
          orderMetadata: { sku: "plus_yearly" },
          currentPeriodStart: "2026-01-01",
          currentPeriodEnd: "2027-01-01",
        },
      }),
    );
    // Entitlement covers the full year.
    expect(db.query.mock.calls[2][1]).toEqual([
      ACCOUNT_ID,
      "plus",
      "2026-01-01",
      "2027-01-01",
      "order-id",
    ]);
    // Monthly grant is a single month slice driven by `interval '1 month'`.
    expect(db.query.mock.calls[3][0]).toContain("interval '1 month'");
    expect(db.query.mock.calls[3][1]).toEqual([
      ACCOUNT_ID,
      "plus",
      "2026-01-01",
      "order-id:2026-01-01",
    ]);
  });

  it("treats renewal like the first cycle, granting once for that period", async () => {
    const db = database();
    linkAccount(db);
    const result = await processWaffoWebhookEvent(
      db,
      event({ eventType: SUBSCRIPTION_RENEWED }),
    );
    expect(result.outcome).toBe("fulfilled");
    expect(db.query.mock.calls[3][0]).toContain("create_monthly_credit_grant");
  });

  it("ignores unknown subscription SKUs without granting", async () => {
    const db = database();
    linkAccount(db);
    const result = await processWaffoWebhookEvent(
      db,
      event({ data: { orderMetadata: { sku: "pro_weekly" } } }),
    );
    expect(result.outcome).toBe("unknown_sku");
    expect(db.query).toHaveBeenCalledTimes(2);
  });

  it("acknowledges payment_succeeded without a second grant", async () => {
    const db = database();
    linkAccount(db);
    const result = await processWaffoWebhookEvent(
      db,
      event({ eventType: SUBSCRIPTION_PAYMENT_SUCCEEDED }),
    );
    expect(result.outcome).toBe("ignored");
    expect(db.query).toHaveBeenCalledTimes(2);
  });

  it("cancels the entitlement without deleting historical grants", async () => {
    const db = database();
    linkAccount(db);
    const result = await processWaffoWebhookEvent(
      db,
      event({ eventType: SUBSCRIPTION_CANCELED }),
    );
    expect(result.outcome).toBe("fulfilled");
    expect(db.query.mock.calls[2][0]).toContain("update_entitlement_status");
    expect(db.query.mock.calls[2][1]).toEqual([ACCOUNT_ID, "order-id", "canceled"]);
    expect(db.query).toHaveBeenCalledTimes(3);
  });

  it("pauses on past_due without issuing a new grant", async () => {
    const db = database();
    linkAccount(db);
    const result = await processWaffoWebhookEvent(
      db,
      event({ eventType: SUBSCRIPTION_PAST_DUE }),
    );
    expect(result.outcome).toBe("fulfilled");
    expect(db.query.mock.calls[2][0]).toContain("update_entitlement_status");
    expect(db.query.mock.calls[2][1]).toEqual([ACCOUNT_ID, "order-id", "paused"]);
    // No monthly grant query is issued for past_due.
    expect(db.query.mock.calls.every(([, sql]) => !String(sql).includes("create_monthly_credit_grant"))).toBe(true);
  });
});

describe("processWaffoWebhookEvent — one-time credit packs", () => {
  it("grants credits_1000 on a completed order", async () => {
    const db = database();
    linkAccount(db);
    const result = await processWaffoWebhookEvent(
      db,
      event({
        eventType: ORDER_COMPLETED,
        data: { orderMetadata: { sku: "credits_1000" } },
      }),
    );
    expect(result.outcome).toBe("fulfilled");
    expect(db.query.mock.calls[2][0]).toContain("create_credit_pack_grant");
    expect(db.query.mock.calls[2][1]).toEqual([ACCOUNT_ID, "pack_1000", "order-id"]);
  });

  it("grants credits_2500 on a completed order", async () => {
    const db = database();
    linkAccount(db);
    const result = await processWaffoWebhookEvent(
      db,
      event({
        eventType: ORDER_COMPLETED,
        data: { orderMetadata: { sku: "credits_2500" } },
      }),
    );
    expect(result.outcome).toBe("fulfilled");
    expect(db.query.mock.calls[2][1]).toEqual([ACCOUNT_ID, "pack_2500", "order-id"]);
  });

  it("does not treat a subscription SKU as a one-time pack", async () => {
    const db = database();
    linkAccount(db);
    const result = await processWaffoWebhookEvent(
      db,
      event({ eventType: ORDER_COMPLETED, data: { orderMetadata: { sku: "plus_monthly" } } }),
    );
    expect(result.outcome).toBe("ignored");
    expect(db.query).toHaveBeenCalledTimes(2);
  });

  it("rejects an unknown product SKU on a completed order", async () => {
    const db = database();
    linkAccount(db);
    const result = await processWaffoWebhookEvent(
      db,
      event({ eventType: ORDER_COMPLETED, data: { orderMetadata: { sku: "credits_9999" } } }),
    );
    expect(result.outcome).toBe("unknown_sku");
    expect(db.query).toHaveBeenCalledTimes(2);
  });
});

describe("Waffo webhook migration", () => {
  const migration = readFileSync(
    new URL("../../db/migrations/20260926000000_waffo_webhook.sql", import.meta.url),
    "utf8",
  );

  it("creates the idempotency ledger keyed on provider + external event id", () => {
    expect(migration).toContain("create table public.billing_webhook_events");
    expect(migration).toContain("provider text not null check (provider = 'waffo')");
    expect(migration).toContain("unique (provider, external_event_id)");
  });

  it("adds entitlement upsert and status-transition functions", () => {
    expect(migration).toContain("create or replace function public.upsert_account_entitlement");
    expect(migration).toContain("on conflict (account_id) do update");
    expect(migration).toContain("create or replace function public.update_entitlement_status");
  });

  it("is additive and does not touch credit grants or the auth schema", () => {
    expect(migration).not.toMatch(/^\s*(drop|truncate)\s/im);
    expect(migration).not.toMatch(/create table public\.credit_grants|neon_auth|auth\.users/i);
  });
});