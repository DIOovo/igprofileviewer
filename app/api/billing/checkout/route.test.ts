import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  createDatabase: vi.fn(),
  ensureAppUser: vi.fn(),
  createWaffoClient: vi.fn(),
  createCheckout: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.createDatabase }));
vi.mock("@/lib/db/entitlements", () => ({ ensureAppUser: mocks.ensureAppUser }));
vi.mock("@/lib/billing/waffo", () => ({ createWaffoClient: mocks.createWaffoClient }));

import { POST } from "./route";
import { getBillingProduct } from "@/lib/billing/products";

const db = { query: vi.fn() };

function authenticatedClient() {
  return { checkout: { authenticated: { create: mocks.createCheckout } } };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APP_URL", "https://scaninsta.com");
  mocks.createDatabase.mockReturnValue(db);
  mocks.createWaffoClient.mockReturnValue(authenticatedClient());
  mocks.ensureAppUser.mockResolvedValue("app-user-id");
  mocks.createCheckout.mockResolvedValue({ checkoutUrl: "https://pay.waffo.ai/checkout/xyz" });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function post(sku: unknown) {
  return POST(new Request("https://scaninsta.com/api/billing/checkout", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sku }),
  }));
}

describe("POST /api/billing/checkout", () => {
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
    expect(mocks.createCheckout).toHaveBeenCalledWith({
      productId: product.productId,
      currency: "USD",
      buyerIdentity: "app-user-id",
      buyerEmail: "member@example.com",
      successUrl: "https://scaninsta.com/billing/success",
      orderMerchantExternalId: expect.any(String),
      metadata: { sku: "pro_yearly" },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ checkoutUrl: "https://pay.waffo.ai/checkout/xyz" });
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