import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WaffoPancakeError } from "@waffo/pancake-ts";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  createDatabase: vi.fn(),
  ensureAppUser: vi.fn(),
  createWaffoClient: vi.fn(),
  createCheckout: vi.fn(),
  createDodoCheckout: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.createDatabase }));
vi.mock("@/lib/db/entitlements", () => ({ ensureAppUser: mocks.ensureAppUser }));
vi.mock("@/lib/billing/waffo", () => ({ createWaffoClient: mocks.createWaffoClient }));
vi.mock("@/lib/billing/dodo-checkout", () => ({ createDodoCheckout: mocks.createDodoCheckout }));

import { POST } from "./route";
import { getBillingProduct } from "@/lib/billing/products";

const db = { query: vi.fn() };
const INTENT_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const SECOND_INTENT_ID = "11111111-2222-4333-8444-555555555555";

function authenticatedClient() {
  return { checkout: { authenticated: { create: mocks.createCheckout } } };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APP_URL", "https://scaninsta.com");
  vi.stubEnv("BILLING_PROVIDER", "waffo");
  mocks.createDatabase.mockReturnValue(db);
  mocks.createWaffoClient.mockReturnValue(authenticatedClient());
  mocks.ensureAppUser.mockResolvedValue("app-user-id");
  mocks.createCheckout.mockResolvedValue({ checkoutUrl: "https://pay.waffo.ai/checkout/xyz" });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function post(
  sku: unknown,
  intentId: unknown = INTENT_ID,
  extra: Record<string, unknown> = {},
) {
  return POST(new Request("https://scaninsta.com/api/billing/checkout", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sku, intentId, ...extra }),
  }));
}

describe("POST /api/billing/checkout", () => {
  it("selects Dodo explicitly, keeps locale and does not call Waffo", async () => {
    vi.stubEnv("BILLING_PROVIDER", "dodo");
    mocks.getCurrentUser.mockResolvedValue({ providerUserId: "u1", email: "member@example.com" });
    mocks.createDodoCheckout.mockResolvedValue("https://checkout.dodopayments.com/session/test");
    const response = await post("pro_monthly", INTENT_ID, { currency: "EUR", locale: "de" });
    expect(response.status).toBe(200);
    expect(mocks.createDodoCheckout).toHaveBeenCalledWith(db, expect.objectContaining({ sku: "pro_monthly", currency: "EUR", locale: "de", accountId: "app-user-id" }));
    expect(mocks.createCheckout).not.toHaveBeenCalled();
  });
  it("never falls back to Waffo or USD on Dodo failure", async () => {
    vi.stubEnv("BILLING_PROVIDER", "dodo");
    mocks.getCurrentUser.mockResolvedValue({ providerUserId: "u1" });
    mocks.createDodoCheckout.mockRejectedValue(new Error("failed"));
    expect((await post("pro_monthly", INTENT_ID, { currency: "EUR" })).status).toBe(500);
    expect(mocks.createCheckout).not.toHaveBeenCalled();
  });
  it("logs the Waffo failure layer without provider messages on a rejected credit checkout", async () => {
    mocks.getCurrentUser.mockResolvedValue({ providerUserId: "u1" });
    mocks.createCheckout.mockRejectedValue(new WaffoPancakeError(400, [
      { layer: "product", message: "private provider details" },
    ]));
    const logger = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const response = await post("credits_1000");
      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toEqual({ error: { code: "CHECKOUT_CREATE_FAILED" } });
      expect(logger).toHaveBeenCalledWith("[billing:checkout] create checkout session failed", {
        sku: "credits_1000", currency: "USD", status: 400, layer: "product",
      });
    } finally {
      logger.mockRestore();
    }
  });
  it("rejects Pass and explicit invalid currencies in Dodo mode", async () => {
    vi.stubEnv("BILLING_PROVIDER", "dodo");
    mocks.getCurrentUser.mockResolvedValue({ providerUserId: "u1" });
    expect((await post("pass_1")).status).toBe(400);
    for (const currency of [null, "GBP", "", 1]) {
      const response = await post("pro_monthly", INTENT_ID, { currency });
      expect(await response.json()).toEqual({ error: { code: "INVALID_CURRENCY" } });
    }
    expect(mocks.createDodoCheckout).not.toHaveBeenCalled();
    expect(mocks.createCheckout).not.toHaveBeenCalled();
  });
  it("returns 401 AUTH_REQUIRED when there is no session", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const response = await post("plus_monthly");
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: { code: "AUTH_REQUIRED" } });
    expect(mocks.createCheckout).not.toHaveBeenCalled();
  });

  it("returns 400 for an unknown SKU", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "u1",
      email: "member@example.com",
    });
    const response = await post("pro_weekly");
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: "INVALID_SKU" } });
    expect(mocks.createCheckout).not.toHaveBeenCalled();
  });

  it("returns 400 when the body is not valid JSON", async () => {
    const response = await POST(new Request("https://scaninsta.com/api/billing/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "not-json",
    }));
    expect(response.status).toBe(400);
  });

  it("returns 400 for a missing or invalid checkout intent", async () => {
    const response = await post("plus_monthly", "not-a-uuid");
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: "INVALID_INTENT" } });
    expect(mocks.createCheckout).not.toHaveBeenCalled();
  });

  it("creates an authenticated checkout with the correct productId and app user identity", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-user-id",
      email: "member@example.com",
    });
    const response = await post("pro_yearly");

    const product = getBillingProduct("pro_yearly");
    expect(mocks.ensureAppUser).toHaveBeenCalledWith(db, {
      providerUserId: "neon-user-id",
      email: "member@example.com",
    });
    expect(mocks.createCheckout).toHaveBeenCalledWith(
      {
        productId: product.productId,
        currency: "USD",
        buyerIdentity: "app-user-id",
        buyerEmail: "member@example.com",
        successUrl: `https://scaninsta.com/billing/success?provider=waffo&intentId=${INTENT_ID}`,
        orderMerchantExternalId: `app-user-id:${INTENT_ID}`,
        metadata: { sku: "pro_yearly" },
      },
      { idempotencyKey: `scaninsta_checkout_app-user-id_pro_yearly_${INTENT_ID}` },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ checkoutUrl: "https://pay.waffo.ai/checkout/xyz" });
  });

  it("uses the independent Team Yearly product", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-user-id",
      email: "member@example.com",
    });

    const response = await post("team_yearly");

    expect(mocks.createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ productId: "PROD_1pKkcRvL7RoR7jYfTxHNC1" }),
      expect.objectContaining({ idempotencyKey: expect.stringContaining("team_yearly") }),
    );
    expect(response.status).toBe(200);
  });

  it.each(["USD", "EUR"] as const)("creates a %s One-Time Pass checkout", async (currency) => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-user-id",
      email: "member@example.com",
    });
    const response = await post("pass_1", INTENT_ID, { currency });
    expect(response.status).toBe(200);
    expect(mocks.createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: "PROD_4tMz0rc6bRo5XF17sRCe0v",
        currency,
        metadata: { sku: "pass_1" },
        successUrl: `https://scaninsta.com/billing/success?purchase=pass&intentId=${INTENT_ID}&returnTo=%2F`,
      }),
      expect.objectContaining({ idempotencyKey: expect.stringContaining("pass_1") }),
    );
  });

  it("preserves a safe localized tool return path in the Pass success URL", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-user-id",
      email: "member@example.com",
    });
    await post("pass_1", INTENT_ID, { currency: "EUR", returnTo: "/de/post-viewer" });
    expect(mocks.createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        successUrl: `https://scaninsta.com/de/billing/success?purchase=pass&intentId=${INTENT_ID}&returnTo=%2Fde%2Fpost-viewer`,
      }),
      expect.anything(),
    );
  });

  it("does not place an external return URL into the Waffo success URL", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-user-id",
      email: "member@example.com",
    });
    await post("pass_1", INTENT_ID, { returnTo: "https://evil.example/steal" });
    expect(mocks.createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        successUrl: `https://scaninsta.com/billing/success?purchase=pass&intentId=${INTENT_ID}&returnTo=%2F`,
      }),
      expect.anything(),
    );
  });

  it("reuses the same Waffo idempotency key for a network retry", async () => {
    mocks.getCurrentUser.mockResolvedValue({ providerUserId: "u1", email: "member@example.com" });

    await post("credits_1000", INTENT_ID);
    await post("credits_1000", INTENT_ID);

    expect(mocks.createCheckout).toHaveBeenCalledTimes(2);
    expect(mocks.createCheckout.mock.calls[0]).toEqual(mocks.createCheckout.mock.calls[1]);
  });

  it("allows an intentional second credit-pack purchase with a new intent", async () => {
    mocks.getCurrentUser.mockResolvedValue({ providerUserId: "u1", email: "member@example.com" });

    await post("credits_1000", INTENT_ID);
    await post("credits_1000", SECOND_INTENT_ID);

    expect(mocks.createCheckout.mock.calls[0][1]).not.toEqual(mocks.createCheckout.mock.calls[1][1]);
    expect(mocks.createCheckout.mock.calls[0][0].orderMerchantExternalId)
      .not.toBe(mocks.createCheckout.mock.calls[1][0].orderMerchantExternalId);
  });

  it("creates an EUR checkout when currency is EUR", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-user-id",
      email: "member@example.com",
    });
    const response = await post("plus_monthly", INTENT_ID, { currency: "EUR" });

    expect(mocks.createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ currency: "EUR", metadata: { sku: "plus_monthly" } }),
      expect.objectContaining({ idempotencyKey: expect.stringContaining("plus_monthly") }),
    );
    expect(response.status).toBe(200);
  });

  it("creates a USD checkout when currency is explicitly USD", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-user-id",
      email: "member@example.com",
    });
    const response = await post("plus_monthly", INTENT_ID, { currency: "USD" });

    expect(mocks.createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ currency: "USD" }),
      expect.anything(),
    );
    expect(response.status).toBe(200);
  });

  it.each(["GBP", "", null, 123, false, {}])(
    "returns 400 INVALID_CURRENCY for an explicitly invalid currency: %p",
    async (currency) => {
      const response = await post("plus_monthly", INTENT_ID, { currency });

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: { code: "INVALID_CURRENCY" } });
      expect(mocks.getCurrentUser).not.toHaveBeenCalled();
      expect(mocks.createWaffoClient).not.toHaveBeenCalled();
      expect(mocks.createCheckout).not.toHaveBeenCalled();
    },
  );

  it("does not retry USD when an EUR checkout fails", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-user-id",
      email: "member@example.com",
    });
    mocks.createCheckout.mockRejectedValue(new Error("EUR checkout failed"));

    const response = await post("plus_monthly", INTENT_ID, { currency: "EUR" });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: { code: "CHECKOUT_CREATE_FAILED" } });
    expect(mocks.createCheckout).toHaveBeenCalledTimes(1);
    expect(mocks.createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ currency: "EUR" }),
      expect.anything(),
    );
  });

  it("returns 500 CHECKOUT_CREATE_FAILED without leaking the provider error", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-user-id",
      email: "member@example.com",
    });
    mocks.createCheckout.mockRejectedValue(new Error("upstream stack trace"));
    const response = await post("team_monthly");
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: { code: "CHECKOUT_CREATE_FAILED" } });
  });
});
