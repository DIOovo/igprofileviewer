import { afterEach, describe, expect, it, vi } from "vitest";
import { billingProvider } from "./provider";
import { dodoProductId } from "./dodo";
afterEach(() => vi.unstubAllEnvs());
describe("billing provider selection", () => {
  it("defaults to Waffo and explicitly switches to Dodo", () => {
    vi.stubEnv("BILLING_PROVIDER", ""); expect(billingProvider()).toBe("waffo");
    vi.stubEnv("BILLING_PROVIDER", "dodo"); expect(billingProvider()).toBe("dodo");
    vi.stubEnv("BILLING_PROVIDER", "waffo"); expect(billingProvider()).toBe("waffo");
    vi.stubEnv("BILLING_PROVIDER", "invalid"); expect(billingProvider).toThrow();
  });
  it("never maps a Dodo product to a Waffo ID or offers Pass", () => {
    vi.stubEnv("DODO_PRODUCT_PRO_MONTHLY", ""); expect(() => dodoProductId("pro_monthly")).toThrow();
    vi.stubEnv("DODO_PRODUCT_PRO_MONTHLY", "PROD_waffo"); expect(() => dodoProductId("pro_monthly")).toThrow();
    vi.stubEnv("DODO_PRODUCT_PRO_MONTHLY", "pdt_test"); expect(dodoProductId("pro_monthly")).toBe("pdt_test");
    expect(() => dodoProductId("pass_1")).toThrow();
  });
});
