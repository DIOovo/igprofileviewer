import { describe, expect, it } from "vitest";
import {
  BILLING_PRODUCTS,
  BILLING_SKUS,
  getBillingProduct,
  isBillingSku,
  skuForCreditPack,
  skuForPlan,
} from "./products";

describe("billing product SKU config", () => {
  it("defines exactly the seven supported SKUs with real product IDs", () => {
    expect(BILLING_SKUS).toEqual([
      "plus_monthly",
      "plus_yearly",
      "pro_monthly",
      "pro_yearly",
      "team_monthly",
      "credits_1000",
      "credits_2500",
    ]);

    const expected = {
      plus_monthly: "PROD_29DlZHUBMAyzuVH1IB1Gsl",
      plus_yearly: "PROD_7jEZKUMIw15oAH6IeZonJA",
      pro_monthly: "PROD_1qiczLWtXdZC0RPAOHGuOW",
      pro_yearly: "PROD_2T8TRvvCOmHtQ2irz7iLN7",
      team_monthly: "PROD_2b9qNRCQBctKV0PU2JraPM",
      credits_1000: "PROD_0k3v0OQ5XsemyS2Ba5EsSZ",
      credits_2500: "PROD_3rxnXp7KeXkTQwUrawchXD",
    };
    for (const [sku, productId] of Object.entries(expected)) {
      expect(getBillingProduct(sku as keyof typeof expected).productId).toBe(productId);
    }
  });

  it("accepts only known SKUs", () => {
    expect(isBillingSku("plus_monthly")).toBe(true);
    expect(isBillingSku("credits_2500")).toBe(true);
    expect(isBillingSku("plan_monthly")).toBe(false);
    expect(isBillingSku(undefined)).toBe(false);
    expect(isBillingSku(42)).toBe(false);
  });

  it("maps paid plans plus period to the expected SKU", () => {
    expect(skuForPlan("plus", "monthly")).toBe("plus_monthly");
    expect(skuForPlan("plus", "yearly")).toBe("plus_yearly");
    expect(skuForPlan("pro", "monthly")).toBe("pro_monthly");
    expect(skuForPlan("pro", "yearly")).toBe("pro_yearly");
    expect(skuForPlan("team", "monthly")).toBe("team_monthly");
    // Team has no annual plan, so a yearly selection still resolves to monthly.
    expect(skuForPlan("team", "yearly")).toBe("team_monthly");
  });

  it("maps credit pack sizes to their SKUs", () => {
    expect(skuForCreditPack(1_000)).toBe("credits_1000");
    expect(skuForCreditPack(2_500)).toBe("credits_2500");
    expect(skuForCreditPack(500)).toBeNull();
  });

  it("keeps product IDs scoped to the config and out of the client mapping helpers", () => {
    expect(BILLING_PRODUCTS.credits_1000.kind).toBe("credits");
    expect(BILLING_PRODUCTS.plus_monthly.kind).toBe("subscription");
    expect(BILLING_PRODUCTS.plus_monthly.plan).toBe("plus");
    expect(BILLING_PRODUCTS.plus_monthly.credits).toBeNull();
  });
});