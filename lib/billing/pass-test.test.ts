import { afterEach, describe, expect, it, vi } from "vitest";
import {
  findPassTestPrice,
  isPassTestEnabled,
  isPassTestUserAuthorized,
  loadPassTestProduct,
} from "./pass-test";

function client(data: Record<string, unknown>) {
  return { graphql: { query: vi.fn().mockResolvedValue({ data }) } } as never;
}

afterEach(() => vi.unstubAllEnvs());

describe("restricted Waffo Pass test configuration", () => {
  it("is fail-closed and authorizes only server-side allowlists", () => {
    expect(isPassTestEnabled()).toBe(false);
    expect(isPassTestUserAuthorized({ providerUserId: "user-1", email: "a@example.com" })).toBe(false);
    vi.stubEnv("ENABLE_WAFFO_PASS_TEST", "true");
    vi.stubEnv("WAFFO_PASS_TEST_USER_IDS", "user-1,user-2");
    expect(isPassTestEnabled()).toBe(true);
    expect(isPassTestUserAuthorized({ providerUserId: "user-1", email: null })).toBe(true);
  });

  it("supports the existing ADMIN_EMAILS allowlist without exposing it to the client", () => {
    vi.stubEnv("ADMIN_EMAILS", "Owner@Example.com");
    expect(isPassTestUserAuthorized({ providerUserId: "other", email: "owner@example.com" })).toBe(true);
  });

  it("loads only an active one-time product from the configured store", async () => {
    vi.stubEnv("WAFFO_STORE_ID", "STO_test");
    vi.stubEnv("WAFFO_TEST_PASS_PRODUCT_ID", "PROD_test");
    const product = await loadPassTestProduct(client({
      store: { id: "STO_test", status: "active" },
      onetimeProducts: [{ id: "PROD_test", name: "Test", status: "active", hasProdVersion: true, prices: [{ currency: "CNY", priceInfo: { amount: "1.00" } }] }],
      subscriptionProducts: [],
    }));
    expect(product).toEqual({ id: "PROD_test", name: "Test", prices: [{ currency: "CNY", amount: "1.00" }] });
    expect(findPassTestPrice(product, "CNY")).toEqual({ currency: "CNY", amount: "1.00" });
    expect(findPassTestPrice(product, "USD")).toBeNull();
  });

  it("refuses to reuse the formal One-Time Pass product", async () => {
    vi.stubEnv("WAFFO_STORE_ID", "STO_test");
    vi.stubEnv("WAFFO_TEST_PASS_PRODUCT_ID", "PROD_4tMz0rc6bRo5XF17sRCe0v");
    await expect(loadPassTestProduct(client({}))).rejects.toThrow("TEST_PRODUCT_MUST_BE_SEPARATE");
  });
});
