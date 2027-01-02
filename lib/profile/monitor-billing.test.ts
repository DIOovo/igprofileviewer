import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DatabaseClient } from "@/lib/db";
import { isMonitorWebhook, processMonitorWebhook, startMonitorCheckout, type MonitorWebhook } from "./monitor-billing";

const calls = vi.hoisted(() => ({ create: vi.fn(), graphql: vi.fn() }));
vi.mock("@/lib/billing/waffo", () => ({
  createWaffoClient: () => ({ checkout: { authenticated: { create: calls.create } }, graphql: { query: calls.graphql } }),
}));
const applicationId = "48e685c4-a0f9-49dc-812b-37342f9215c6";
const checkoutId = "8de6036a-8789-4de8-8e07-4c7f9177541e";
const productId = "PROD_configured";
const activated: MonitorWebhook = {
  id: "event1", eventType: "subscription.activated", mode: "prod",
  timestamp: "2027-01-02T10:00:00Z",
  data: {
    orderId: "ORD_123",
    orderMetadata: { billingPurpose: "profile_monitor_monthly" },
    productMetadata: { scaninstaPurpose: "profile_monitor_monthly" },
    merchantProvidedBuyerIdentity: `scaninsta-monitor:${applicationId}`,
    orderMerchantExternalId: `scaninsta-monitor:${checkoutId}`,
    currency: "USD", billingPeriod: "monthly",
    currentPeriodStart: "2027-01-02T10:00:00Z", currentPeriodEnd: "2027-02-02T10:00:00Z",
  },
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("WAFFO_PRODUCT_PROFILE_MONITOR_MONTHLY", productId);
  vi.stubEnv("SCANINSTA_DEPLOYMENT_ENV", "production");
  vi.stubEnv("WAFFO_STORE_ID", "STO_configured");
});
afterEach(() => vi.unstubAllEnvs());

describe("Waffo profile monitoring", () => {
  it("pins the monthly checkout to USD 5.99 and reuses the persisted key on retry", async () => {
    const query = vi.fn().mockResolvedValue([{ application_id: applicationId, checkout_id: checkoutId, state: "checkout" }]);
    const db = { query } as DatabaseClient;
    calls.create.mockResolvedValue({ checkoutUrl: "https://checkout.waffo.ai/example" });

    await startMonitorCheckout(db, "pilot@example.test", "pt-br");
    await startMonitorCheckout(db, "pilot@example.test", "pt-br");
    expect(calls.create.mock.calls[0]).toEqual(calls.create.mock.calls[1]);
    expect(calls.create).toHaveBeenCalledWith(expect.objectContaining({
      productId,
      currency: "USD",
      priceSnapshot: { amount: "5.99", taxCategory: "saas" },
      withTrial: false,
      orderMerchantExternalId: `scaninsta-monitor:${checkoutId}`,
      buyerIdentity: `scaninsta-monitor:${applicationId}`,
      successUrl: "https://scaninsta.com/internal/profile-monitor/setup?lang=pt-br&checkout=returned",
    }), { idempotencyKey: `scaninsta_monitor_${checkoutId}` });
  });

  it("keeps an existing subscriber in account management without creating another checkout", async () => {
    const query = vi.fn().mockResolvedValue([{ application_id: applicationId, checkout_id: checkoutId, state: "manage" }]);
    expect(await startMonitorCheckout({ query } as DatabaseClient, "pilot@example.test", "en")).toEqual({ state: "manage" });
    expect(calls.create).not.toHaveBeenCalled();
  });

  it("limits fulfillment to a signed, trusted monthly subscription and ignores test mode in production", async () => {
    const query = vi.fn().mockResolvedValue([{ checkout_id: checkoutId }]);
    const db = { query } as DatabaseClient;
    expect(isMonitorWebhook(activated)).toBe(true);
    expect(await processMonitorWebhook(db, { ...activated, mode: "test" })).toBe("ignored");
    expect(await processMonitorWebhook(db, { ...activated, data: { ...activated.data, productMetadata: {} } })).toBe("ignored");
    expect(query).not.toHaveBeenCalled();
    expect(await processMonitorWebhook(db, activated)).toBe("recorded");
    expect(query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("waffo_order_id is null or o.waffo_order_id = $3"),
      [checkoutId, applicationId, "ORD_123", "active", "2027-01-02T10:00:00.000Z", "2027-02-02T10:00:00.000Z"]);
  });

  it("keeps canceling access through the paid period and does not extend from a receipt", async () => {
    const query = vi.fn().mockResolvedValue([{ checkout_id: checkoutId }]);
    const db = { query } as DatabaseClient;
    await processMonitorWebhook(db, { ...activated, eventType: "subscription.canceling" });
    expect(query.mock.calls[0][1].slice(3)).toEqual(["canceling", "2027-01-02T10:00:00.000Z", null]);

    await processMonitorWebhook(db, { ...activated, eventType: "subscription.payment_succeeded",
      eventId: "PAY_PILOT", data: { ...activated.data, paymentStatus: "succeeded", chargedAmount: "5.99" } });
    expect(query.mock.calls[1][0]).toContain("on conflict do nothing");
    expect(query.mock.calls[1][1].slice(3, 6)).toEqual(["subscription.payment_succeeded", "PAY_PILOT", "5.99"]);
  });

  it("pauses only the fully refunded current period", async () => {
    const query = vi.fn().mockResolvedValueOnce([{ paid_until: "2027-02-02T10:00:00Z" }]).mockResolvedValue([]);
    calls.graphql.mockResolvedValue({ data: { payments: [{ status: "succeeded", refundStatus: "refunded" }] } });
    await processMonitorWebhook({ query } as DatabaseClient, { ...activated, eventType: "refund.succeeded",
      eventId: "REF_PILOT", data: { ...activated.data, refundStatus: "succeeded", refundedAmount: "5.99" } });
    expect(query.mock.calls[1][0]).toContain("and paid_until = $3::timestamptz");
    expect(query.mock.calls[1][1]).toEqual([checkoutId, "ORD_123", "2027-02-02T10:00:00Z"]);
  });
});
