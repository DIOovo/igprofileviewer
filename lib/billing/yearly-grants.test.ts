import { describe, expect, it, vi } from "vitest";
import type { DatabaseClient } from "@/lib/db";
import { runYearlyGrantScheduler } from "./yearly-grants";
import { slotKey } from "./subscription-slots";

function database(): DatabaseClient & { query: ReturnType<typeof vi.fn> } {
  return { query: vi.fn() } as unknown as DatabaseClient & { query: ReturnType<typeof vi.fn> };
}

function yearlyRow(overrides: Record<string, unknown> = {}) {
  return {
    account_id: "account-id",
    plan: "plus",
    billing_period_start: "2026-10-17T00:00:00.000Z",
    billing_period_end: "2027-10-17T00:00:00.000Z",
    external_subscription_ref: "order-id",
    ...overrides,
  };
}

/** The only writes the scheduler issues are create_monthly_credit_grant calls. */
function grantCalls(db: ReturnType<typeof database>) {
  return db.query.mock.calls.filter(([sql]) => String(sql).includes("create_monthly_credit_grant"));
}

describe("runYearlyGrantScheduler", () => {
  it("grants the current monthly slice for a Plus yearly in month 2", async () => {
    const db = database();
    db.query.mockResolvedValue([yearlyRow()]);
    const now = new Date("2026-11-20T00:00:00Z");

    const result = await runYearlyGrantScheduler(db, now);

    expect(result).toEqual({ processed: 1, granted: 1 });
    const grants = grantCalls(db);
    expect(grants).toHaveLength(1);
    // plan=plus -> 1000 credits (resolved inside create_monthly_credit_grant).
    expect(grants[0][1]).toEqual([
      "account-id",
      "plus",
      "2026-11-17T00:00:00.000Z",
      "2026-12-17T00:00:00.000Z",
      "order-id:2026-11-17",
    ]);
  });

  it("grants as Pro for a Pro yearly entitlement", async () => {
    const db = database();
    db.query.mockResolvedValue([yearlyRow({ plan: "pro" })]);
    const now = new Date("2026-11-20T00:00:00Z");

    await runYearlyGrantScheduler(db, now);

    expect(grantCalls(db)[0][1][1]).toBe("pro");
  });

  it("grants the current monthly slice for a Team yearly entitlement", async () => {
    const db = database();
    db.query.mockResolvedValue([yearlyRow({ plan: "team" })]);

    await runYearlyGrantScheduler(db, new Date("2026-11-20T00:00:00Z"));

    expect(grantCalls(db)[0][1]).toEqual([
      "account-id",
      "team",
      "2026-11-17T00:00:00.000Z",
      "2026-12-17T00:00:00.000Z",
      "order-id:2026-11-17",
    ]);
  });

  it("produces a stable reference so a second run is an idempotent no-op", async () => {
    const db = database();
    db.query.mockResolvedValue([yearlyRow()]);
    const now = new Date("2026-11-20T00:00:00Z");

    await runYearlyGrantScheduler(db, now);
    await runYearlyGrantScheduler(db, now);

    const grants = grantCalls(db);
    expect(grants).toHaveLength(2);
    // Same external_reference both runs -> the unique key dedupes, no new credits.
    expect(grants[0][1][4]).toBe(grants[1][1][4]);
  });

  it("matches the webhook's slice-0 reference during the first month", async () => {
    const db = database();
    db.query.mockResolvedValue([yearlyRow()]);
    const now = new Date("2026-10-20T00:00:00Z");

    await runYearlyGrantScheduler(db, now);

    // slice 0 key = canonical UTC date of the annual start (same as the webhook).
    expect(grantCalls(db)[0][1][4]).toBe(`order-id:${slotKey(new Date("2026-10-17T00:00:00Z"))}`);
    expect(grantCalls(db)[0][1][4]).toBe("order-id:2026-10-17");
  });

  it("issues a distinct reference when advancing into the next slice", async () => {
    const db = database();
    db.query.mockResolvedValue([yearlyRow()]);

    await runYearlyGrantScheduler(db, new Date("2026-11-20T00:00:00Z"));
    await runYearlyGrantScheduler(db, new Date("2026-12-20T00:00:00Z"));

    const grants = grantCalls(db);
    expect(grants).toHaveLength(2);
    expect(grants[0][1][4]).toBe("order-id:2026-11-17");
    expect(grants[1][1][4]).toBe("order-id:2026-12-17");
  });

  describe("scoping the query to eligible entitlements", () => {
    it("only selects active paid yearly entitlements within their period", async () => {
      const db = database();
      db.query.mockResolvedValue([]);
      await runYearlyGrantScheduler(db, new Date("2026-11-20T00:00:00Z"));

      const sql = String(db.query.mock.calls[0][0]);
      expect(sql).toContain("status = 'active'"); // excludes canceled/paused/past_due/expired
      expect(sql).toContain("plan in ('plus', 'pro', 'team')");
      expect(sql).toContain("interval '11 months'"); // yearly (span ~12mo) vs monthly (span ~1mo)
      expect(sql).toContain("billing_period_start <= $1::timestamptz"); // started
      expect(sql).toContain("billing_period_end > $1::timestamptz"); // not yet ended
    });

    it("skips a yearly entitlement whose subscription reference is missing", async () => {
      const db = database();
      db.query.mockResolvedValue([yearlyRow({ external_subscription_ref: null })]);
      const result = await runYearlyGrantScheduler(db, new Date("2026-11-20T00:00:00Z"));
      expect(result).toEqual({ processed: 1, granted: 0 });
      expect(grantCalls(db)).toHaveLength(0);
    });
  });
});
