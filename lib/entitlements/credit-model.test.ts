import { describe, expect, it } from "vitest";
import { CreditLedgerModel } from "./credit-model";
import { CREDIT_PACKS, PLAN_LIMITS } from "./plans";

describe("entitlement plan configuration", () => {
  it("keeps all service limits in one canonical config", () => {
    expect(PLAN_LIMITS).toEqual({
      free: { dailyLookups: 3, monthlyCredits: null, batchSize: 1, trackingProfiles: 0, apiAccess: false, seats: 1 },
      plus: { dailyLookups: null, monthlyCredits: 1000, batchSize: 50, trackingProfiles: 0, apiAccess: false, seats: 1 },
      pro: { dailyLookups: null, monthlyCredits: 3000, batchSize: 500, trackingProfiles: 20, apiAccess: false, seats: 1 },
      team: { dailyLookups: null, monthlyCredits: 8000, batchSize: 5000, trackingProfiles: 100, apiAccess: true, seats: 5 },
    });
    expect(CREDIT_PACKS).toEqual({
      pack_1000: { credits: 1000, priceUsd: 9, validityMonths: 12 },
      pack_2500: { credits: 2500, priceUsd: 19, validityMonths: 12 },
    });
  });
});

describe("credit grant model", () => {
  it.each([["plus", 1000], ["pro", 3000], ["team", 8000]] as const)(
    "%s allows its monthly grant and rejects the next credit",
    async (plan, credits) => {
      const ledger = new CreditLedgerModel();
      ledger.addMonthlyGrant("account", plan, new Date("2026-09-01Z"), new Date("2026-10-01Z"), "monthly");
      expect((await ledger.reserve("account", "all", credits, new Date("2026-09-02Z"))).ok).toBe(true);
      expect(await ledger.reserve("account", "over", 1, new Date("2026-09-02Z"))).toEqual({ ok: false, reason: "limit_reached" });
    },
  );

  it("stacks packs, gives them a 12-calendar-month expiry, and consumes earliest expiry first", async () => {
    const ledger = new CreditLedgerModel();
    ledger.addPackGrant("account", "pack_1000", new Date("2026-09-25Z"), "pack-a");
    ledger.addPackGrant("account", "pack_2500", new Date("2026-09-25Z"), "pack-b");
    ledger.addMonthlyGrant("account", "plus", new Date("2026-09-01Z"), new Date("2026-10-01Z"), "monthly");
    const result = await ledger.reserve("account", "operation", 1001, new Date("2026-09-26Z"));
    expect(result.ok && result.reservation.allocations.map(({ grantId, credits }) => ({ grantId, credits }))).toEqual([
      { grantId: "monthly", credits: 1000 },
      { grantId: "pack-a", credits: 1 },
    ]);
    expect(ledger.getGrant("pack-a")?.expiresAt.toISOString()).toBe("2027-09-25T00:00:00.000Z");
  });

  it("serializes concurrent reservations so one remaining credit cannot be overspent", async () => {
    const ledger = new CreditLedgerModel();
    ledger.addMonthlyGrant("account", "plus", new Date("2026-09-01Z"), new Date("2026-10-01Z"), "monthly");
    const seed = await ledger.reserve("account", "seed", 999, new Date("2026-09-02Z"));
    expect(seed.ok).toBe(true);
    const results = await Promise.all([
      ledger.reserve("account", "a", 1, new Date("2026-09-02Z")),
      ledger.reserve("account", "b", 1, new Date("2026-09-02Z")),
    ]);
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
  });

  it("restores grant capacity when provider work fails and the reservation is released", async () => {
    const ledger = new CreditLedgerModel();
    ledger.addMonthlyGrant("account", "plus", new Date("2026-09-01Z"), new Date("2026-10-01Z"), "monthly");
    const result = await ledger.reserve("account", "failed", 1, new Date("2026-09-02Z"));
    if (!result.ok) throw new Error("expected reservation");
    await ledger.release(result.reservation);
    expect(ledger.getGrant("monthly")?.remaining).toBe(1000);
  });
});
