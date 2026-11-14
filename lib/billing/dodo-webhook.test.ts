import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type DodoPayments from "dodopayments";
import { processDodoWebhook } from "./dodo-webhook";
const account = "11111111-2222-4333-8444-555555555555";
const intent = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const metadata = { account_id: account, intent_id: intent, sku: "credits_1000" };
const payment = { payment_id: "pay_test", business_id: "bus_test", status: "succeeded", metadata,
  service_periods: [], subscription_ids: [], product_cart: [{ product_id: "pdt_pack", quantity: 1 }] };
function setup(p = payment) {
  const db = { query: vi.fn().mockImplementation((sql: string) => Promise.resolve(
    sql.includes("as trusted") ? [{ trusted: true }] : [{ outcome: "fulfilled" }],
  )) };
  const api = { payments: { retrieve: vi.fn().mockResolvedValue(p) }, subscriptions: { retrieve: vi.fn() } };
  return { db, api, client: api as unknown as DodoPayments };
}
beforeEach(() => {
  vi.stubEnv("DODO_PAYMENTS_BUSINESS_ID", "bus_test");
  vi.stubEnv("DODO_PRODUCT_CREDITS_1000", "pdt_pack");
  vi.stubEnv("DODO_PRODUCT_TEAM_YEARLY", "pdt_team");
});
afterEach(() => vi.unstubAllEnvs());
describe("Dodo fulfillment", () => {
  it("records a conversion receipt only after positive payment fulfillment commits", async () => {
    const { db, api, client } = setup();
    api.payments.retrieve.mockResolvedValue({ ...payment, total_amount: 900 });
    await processDodoWebhook(db, client, "evt", { type: "payment.succeeded", data: { payment_id: "pay_test" } });
    expect(String(db.query.mock.calls[1][0])).toContain("process_dodo_webhook_event");
    expect(String(db.query.mock.calls[2][0])).toContain("purchase_conversion_receipts");
    expect(db.query.mock.calls[2][1]).toEqual(["dodo", account, intent, "pay_test", "credits_1000", "evt"]);
  });
  it("does not record a conversion if fulfillment fails or the authoritative amount is zero", async () => {
    const { db, api, client } = setup();
    api.payments.retrieve.mockResolvedValue({ ...payment, total_amount: 900 });
    db.query.mockImplementation((sql: string) => {
      if (sql.includes("process_dodo_webhook_event")) throw new Error("rollback");
      return Promise.resolve([{ trusted: true }]);
    });
    await expect(processDodoWebhook(db, client, "evt", { type: "payment.succeeded", data: { payment_id: "pay_test" } })).rejects.toThrow("rollback");
    expect(db.query.mock.calls.some(([sql]) => String(sql).includes("purchase_conversion_receipts"))).toBe(false);
    const zero = setup();
    zero.api.payments.retrieve.mockResolvedValue({ ...payment, total_amount: 0 });
    await processDodoWebhook(zero.db, zero.client, "evt_zero", { type: "payment.succeeded", data: { payment_id: "pay_test" } });
    expect(zero.db.query.mock.calls).toHaveLength(2);
  });
  it("fulfills a paid pack against the trusted intent and atomic RPC", async () => {
    const { db, client } = setup();
    await expect(processDodoWebhook(db, client, "evt", { type: "payment.succeeded", data: { payment_id: "pay_test" } })).resolves.toBe("fulfilled");
    expect(db.query.mock.calls[1][1]).toEqual(["evt", "payment.succeeded", account, intent, "pdt_pack", "pay_test", null, null, null, null]);
  });
  it("ignores an authoritative payment for another site's product without writing any ledger", async () => {
    const { db, api, client } = setup();
    api.payments.retrieve.mockResolvedValue({ ...payment, metadata: { site_id: "other-site", product_key: "other-product" }, product_cart: [{ product_id: "pdt_other", quantity: 1 }] });
    await expect(processDodoWebhook(db, client, "evt", { type: "payment.succeeded", data: { payment_id: "pay_test" } })).resolves.toBe("ignored");
    expect(db.query).not.toHaveBeenCalled();
  });
  it("does not silently ignore a configured product with missing purchase metadata", async () => {
    const { db, api, client } = setup();
    api.payments.retrieve.mockResolvedValue({ ...payment, metadata: {} });
    await expect(processDodoWebhook(db, client, "evt", { type: "payment.succeeded", data: { payment_id: "pay_test" } })).rejects.toThrow("DODO_IDENTITY_OR_PRODUCT_MISMATCH");
    expect(db.query).not.toHaveBeenCalled();
  });
  it("ignores foreign subscription notifications without granting or changing entitlements", async () => {
    const { db, api, client } = setup();
    api.subscriptions.retrieve.mockResolvedValue({ subscription_id: "sub_other", product_id: "pdt_other", metadata: { site_id: "other-site" }, status: "active" });
    await expect(processDodoWebhook(db, client, "evt", { type: "subscription.active", data: { subscription_id: "sub_other" } })).resolves.toBe("ignored");
    expect(db.query).not.toHaveBeenCalled();
  });
  it("does not grant for failed payments or a browser redirect", async () => {
    const { db, client } = setup();
    await expect(processDodoWebhook(db, client, "evt", { type: "payment.failed", data: {} })).resolves.toBe("ignored");
    expect(db.query).not.toHaveBeenCalled();
  });
  it("rejects a non-successful authoritative payment", async () => {
    const { db, client } = setup({ ...payment, status: "failed" });
    await expect(processDodoWebhook(db, client, "evt", { type: "payment.succeeded", data: { payment_id: "pay_test" } })).rejects.toThrow();
    expect(db.query).not.toHaveBeenCalled();
  });
  it("rejects a forged identity, wrong product, business or Pass SKU", async () => {
    for (const override of [
      { metadata: { ...metadata, account_id: "bad" } },
      { product_cart: [{ product_id: "pdt_wrong", quantity: 1 }] },
      { business_id: "bus_wrong" },
      { metadata: { ...metadata, sku: "pass_1" } },
    ]) {
      const { db, client } = setup({ ...payment, ...override });
      await expect(processDodoWebhook(db, client, "evt", { type: "payment.succeeded", data: { payment_id: "pay_test" } })).rejects.toThrow();
      expect(db.query).not.toHaveBeenCalled();
    }
  });
  it("maps Team Yearly paid service periods for monthly 8000-credit fulfillment", async () => {
    const { db, api, client } = setup();
    const subMeta = { ...metadata, sku: "team_yearly" };
    api.payments.retrieve.mockResolvedValue({ ...payment, metadata: subMeta, charge_type: "new", subscription_ids: ["sub_test"], service_periods: [{ subscription_id: "sub_test", starts_at: "2026-11-10T12:58:55.224Z", ends_at: "2027-11-10T12:58:55.224Z", proration_factor: "1" }] });
    api.subscriptions.retrieve.mockResolvedValue({ subscription_id: "sub_test", product_id: "pdt_team", metadata: subMeta, status: "active", quantity: 1, payment_frequency_count: 1, payment_frequency_interval: "Year" });
    await processDodoWebhook(db, client, "evt", { type: "payment.succeeded", data: { payment_id: "pay_test" } });
    expect(db.query.mock.calls[1][1]).toEqual(["evt", "payment.succeeded", account, intent, "pdt_team", "pay_test", "sub_test", "2026-11-10T12:58:55.224Z", "2027-11-10T12:58:55.224Z", "active"]);
  });
  it("subscription activation alone never grants credits", async () => {
    const { db, api, client } = setup();
    api.subscriptions.retrieve.mockResolvedValue({ subscription_id: "sub_test", product_id: "pdt_team", metadata: { ...metadata, sku: "team_yearly" }, status: "active" });
    await processDodoWebhook(db, client, "evt", { type: "subscription.active", data: { subscription_id: "sub_test" } });
    expect(db.query.mock.calls[0][1]?.[1]).toBe("subscription.status");
  });
  it("propagates database failure so the webhook is retried", async () => {
    const { db, client } = setup(); db.query.mockRejectedValueOnce(new Error("rollback"));
    await expect(processDodoWebhook(db, client, "evt", { type: "payment.succeeded", data: { payment_id: "pay_test" } })).rejects.toThrow("rollback");
    await expect(processDodoWebhook(db, client, "evt", { type: "payment.succeeded", data: { payment_id: "pay_test" } })).resolves.toBe("fulfilled");
  });
  it("rejects forged static-link metadata without a matching checkout or paid subscription", async () => {
    const { db, client } = setup();
    db.query.mockResolvedValueOnce([{ trusted: false }] as never);
    await expect(processDodoWebhook(db, client, "evt", { type: "payment.succeeded", data: { payment_id: "pay_test" } })).rejects.toThrow("DODO_UNTRUSTED_CHECKOUT_SESSION");
    expect(db.query).toHaveBeenCalledTimes(1);
  });
});
