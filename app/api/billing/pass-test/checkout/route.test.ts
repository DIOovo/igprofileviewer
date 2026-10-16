import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  enabled: vi.fn(), authorized: vi.fn(), loadProduct: vi.fn(), findPrice: vi.fn(),
  getCurrentUser: vi.fn(), createDatabase: vi.fn(), createClient: vi.fn(),
  ensureAppUser: vi.fn(), checkDatabase: vi.fn(), createIntent: vi.fn(), markCreated: vi.fn(),
  createCheckout: vi.fn(),
}));
vi.mock("@/lib/billing/pass-test", () => ({
  PASS_TEST_PURPOSE: "pass_test",
  isPassTestEnabled: mocks.enabled,
  isPassTestUserAuthorized: mocks.authorized,
  loadPassTestProduct: mocks.loadProduct,
  findPassTestPrice: mocks.findPrice,
}));
vi.mock("@/lib/auth/server", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/billing/waffo", () => ({ createWaffoClient: mocks.createClient }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.createDatabase }));
vi.mock("@/lib/db/entitlements", () => ({ ensureAppUser: mocks.ensureAppUser }));
vi.mock("@/lib/db/pass-test", () => ({
  checkPassTestDatabase: mocks.checkDatabase,
  createPassTestIntent: mocks.createIntent,
  markPassTestCheckoutCreated: mocks.markCreated,
}));
import { POST } from "./route";

const intentId = "11111111-2222-4333-8444-555555555555";
const user = { providerUserId: "auth-user", email: "admin@example.com" };
function request(body: Record<string, unknown> = {}) {
  return new Request("https://scaninsta.com/api/billing/pass-test/checkout", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ intentId, currency: "CNY", locale: "en", ...body }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APP_URL", "https://scaninsta.com");
  mocks.enabled.mockReturnValue(true); mocks.getCurrentUser.mockResolvedValue(user);
  mocks.authorized.mockReturnValue(true); mocks.createDatabase.mockReturnValue({ query: vi.fn() });
  mocks.createClient.mockReturnValue({ checkout: { authenticated: { create: mocks.createCheckout } } });
  mocks.checkDatabase.mockResolvedValue(true); mocks.ensureAppUser.mockResolvedValue("app-user");
  mocks.loadProduct.mockResolvedValue({ id: "PROD_test", name: "Test", prices: [{ currency: "CNY", amount: "1.00" }] });
  mocks.findPrice.mockReturnValue({ currency: "CNY", amount: "1.00" });
  mocks.createCheckout.mockResolvedValue({ sessionId: "session", checkoutUrl: "https://checkout.example/test" });
});

afterEach(() => vi.unstubAllEnvs());

describe("POST /api/billing/pass-test/checkout", () => {
  it("fails closed while the test switch is disabled", async () => {
    mocks.enabled.mockReturnValue(false);
    expect((await POST(request())).status).toBe(404);
    expect(mocks.getCurrentUser).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated and unauthorized users", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce(null);
    expect((await POST(request())).status).toBe(401);
    mocks.getCurrentUser.mockResolvedValue(user); mocks.authorized.mockReturnValue(false);
    expect((await POST(request())).status).toBe(404);
    expect(mocks.createCheckout).not.toHaveBeenCalled();
  });

  it("rejects client-supplied Product IDs and amounts", async () => {
    expect((await POST(request({ productId: "PROD_attacker" }))).status).toBe(400);
    expect((await POST(request({ amount: "0.01" }))).status).toBe(400);
    expect(mocks.createCheckout).not.toHaveBeenCalled();
  });

  it("blocks Checkout when the Pass RPC/test audit schema is not ready", async () => {
    mocks.checkDatabase.mockResolvedValue(false);
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: "PASS_TEST_DATABASE_NOT_READY" } });
    expect(mocks.createCheckout).not.toHaveBeenCalled();
  });

  it("creates an idempotent Checkout only from the trusted product and catalog price", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(mocks.createIntent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      productId: "PROD_test", amount: "1.00", currency: "CNY", buyerIdentity: "app-user",
    }));
    expect(mocks.createCheckout).toHaveBeenCalledWith({
      productId: "PROD_test", currency: "CNY", buyerIdentity: "app-user",
      buyerEmail: "admin@example.com",
      successUrl: `https://scaninsta.com/pass-test?payment=returned&intentId=${intentId}`,
      orderMerchantExternalId: `pass-test:app-user:${intentId}`,
      metadata: { sku: "pass_1", billingPurpose: "pass_test", testIntentId: intentId },
    }, { idempotencyKey: `scaninsta_pass_test_app-user_${intentId}` });
    expect(mocks.markCreated).toHaveBeenCalledWith(expect.anything(), intentId, "session");
  });

  it("does not silently use another currency", async () => {
    mocks.findPrice.mockReturnValue(null);
    const response = await POST(request({ currency: "USD" }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: "TEST_CURRENCY_NOT_CONFIGURED" } });
    expect(mocks.createCheckout).not.toHaveBeenCalled();
  });
});
