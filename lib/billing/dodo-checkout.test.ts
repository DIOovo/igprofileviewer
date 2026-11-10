import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DatabaseClient } from "@/lib/db";
const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("./dodo", () => ({
  dodoProductId: (sku: string) => { if (sku === "pass_1") throw new Error("unsupported"); return "pdt_example"; },
  createDodoClient: () => ({ checkoutSessions: { create: mocks.create } }),
}));
import { createDodoCheckout } from "./dodo-checkout";
const input = { accountId: "11111111-2222-4333-8444-555555555555", intentId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", sku: "pro_monthly" as const, currency: "EUR" as const, email: "test@example.test", appUrl: "https://example.test", locale: "de" };
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DODO_PAYMENTS_ENVIRONMENT", "live_mode");
  vi.stubEnv("DODO_PAYMENTS_BUSINESS_ID", "bus_test");
  vi.stubEnv("DODO_PAYMENTS_WEBHOOK_KEY", "test-signing-key");
  mocks.create.mockResolvedValue({ session_id: "cks_test", checkout_url: "https://checkout.dodopayments.com/session/cks_test" });
});
afterEach(() => vi.unstubAllEnvs());
describe("Dodo persistent checkout intents", () => {
  it("creates one trusted product, preserves locale and leaves currency conversion to Dodo", async () => {
    const db = { query: vi.fn().mockResolvedValue([{ intent_id: input.intentId }]) };
    await createDodoCheckout(db, input);
    const body = mocks.create.mock.calls[0][0];
    expect(body.product_cart).toEqual([{ product_id: "pdt_example", quantity: 1 }]);
    expect(body.feature_flags).toEqual({ single_page: true, allow_phone_number_collection: false });
    expect(body.minimal_address).toBe(true);
    expect(body.customer).toEqual({ email: input.email });
    expect(body).not.toHaveProperty("confirm");
    expect(body).not.toHaveProperty("billing_currency");
    expect(body.metadata).toMatchObject({ account_id: input.accountId, intent_id: input.intentId, sku: input.sku });
    expect(body.return_url).toContain("/de/billing/success?provider=dodo&intentId=");
    expect(body.cancel_url).toBe("https://example.test/de/pricing");
  });
  it("reuses a persisted session on retry without another provider POST", async () => {
    const db = { query: vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{
      sku: input.sku, product_id: "pdt_example", currency: "EUR", checkout_url: "https://checkout.dodopayments.com/session/existing", created_at: new Date().toISOString(),
    }]) };
    await expect(createDodoCheckout(db, input)).resolves.toContain("existing");
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("never retries an uncertain or concurrently creating intent", async () => {
    const db = { query: vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{
      sku: input.sku, product_id: "pdt_example", currency: "EUR", checkout_url: null, created_at: new Date().toISOString(),
    }]) };
    await expect(createDodoCheckout(db, input)).rejects.toThrow("CHECKOUT_INTENT_PENDING");
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("keeps a failed creation claimed so network ambiguity cannot create a second session", async () => {
    const query = vi.fn().mockResolvedValue([{ intent_id: input.intentId }]);
    mocks.create.mockRejectedValue(new Error("timeout"));
    await expect(createDodoCheckout({ query } as DatabaseClient, input)).rejects.toThrow("timeout");
    expect(query).toHaveBeenCalledTimes(1);
  });
  it("rejects mutation of an existing intent", async () => {
    const db = { query: vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{
      sku: "credits_1000", product_id: "pdt_example", currency: "EUR", checkout_url: "unused", created_at: new Date().toISOString(),
    }]) };
    await expect(createDodoCheckout(db, input)).rejects.toThrow("MISMATCH");
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
