import { describe, expect, it, vi } from "vitest";
import { claimPurchaseConversion, recordPurchaseConversion, recordWaffoPurchaseConversion } from "./purchase-conversion";
import type { WaffoWebhookEvent } from "./webhook";
const accountId = "11111111-2222-4333-8444-555555555555";
const intentId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
function event(): WaffoWebhookEvent {
  return { id: "evt_paid", eventType: "order.completed", storeId: "store", data: {
    orderId: "order", orderStatus: "completed", chargedAmount: "9.00",
    merchantProvidedBuyerIdentity: accountId,
    orderMerchantExternalId: `${accountId}:${intentId}`,
    orderMetadata: { sku: "credits_1000" },
  } };
}
describe("confirmed purchase receipts", () => {
  it("records only a persisted paid delivery, using a unique checkout/payment key", async () => {
    const db = { query: vi.fn().mockResolvedValue([]) };
    await recordWaffoPurchaseConversion(db, event());
    expect(db.query).toHaveBeenCalledOnce();
    const [sql, params] = db.query.mock.calls[0];
    expect(sql).toContain("status='processed'");
    expect(sql).toContain("on conflict do nothing");
    expect(params).toEqual(["waffo", accountId, intentId, "order", "credits_1000", "evt_paid"]);
  });
  it("does not treat activation, failed/zero payments, unknown products or mismatched ownership as a purchase", async () => {
    for (const change of [
      (e: WaffoWebhookEvent) => { e.eventType = "subscription.activated"; },
      (e: WaffoWebhookEvent) => { e.data.orderStatus = "failed"; },
      (e: WaffoWebhookEvent) => { e.data.chargedAmount = "0.00"; },
      (e: WaffoWebhookEvent) => { delete e.data.chargedAmount; },
      (e: WaffoWebhookEvent) => { e.data.orderMetadata = { sku: "unknown" }; },
      (e: WaffoWebhookEvent) => { e.data.orderMerchantExternalId = `wrong:${intentId}`; },
    ]) {
      const e = event(); change(e);
      const db = { query: vi.fn() };
      await recordWaffoPurchaseConversion(db, e);
      expect(db.query).not.toHaveBeenCalled();
    }
  });
  it("does not break financial fulfillment if analytics storage is unavailable", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const db = { query: vi.fn().mockRejectedValue(new Error("unavailable")) };
    await expect(recordPurchaseConversion(db, { provider: "dodo", accountId, intentId, paymentId: "pay", sku: "credits_1000", eventId: "evt" })).resolves.toBeUndefined();
    log.mockRestore();
  });
  it("claims through an account-scoped atomic update; subsequent access cannot replay", async () => {
    const db = { query: vi.fn().mockResolvedValueOnce([{ sku: "pro_monthly" }]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ exists: true }]) };
    expect(await claimPurchaseConversion(db, "dodo", accountId, intentId)).toEqual({ state: "ready", sku: "pro_monthly" });
    expect(await claimPurchaseConversion(db, "dodo", accountId, intentId)).toEqual({ state: "already_claimed" });
    expect(db.query.mock.calls[0][0]).toContain("claimed_at is null");
    expect(db.query.mock.calls[0][1]).toEqual(["dodo", accountId, intentId]);
  });
  it("has no permit when the payment is not confirmed or belongs to another account", async () => {
    const db = { query: vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{ exists: false }]) };
    expect(await claimPurchaseConversion(db, "waffo", accountId, intentId)).toEqual({ state: "pending" });
  });
});
