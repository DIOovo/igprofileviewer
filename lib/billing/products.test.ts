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
  it("defines the supported SKUs with the new-store product IDs", () => {
    expect(BILLING_SKUS).toEqual([
      "plus_monthly",
      "plus_yearly",
      "pro_monthly",
      "pro_yearly",
      "team_monthly",
      "team_yearly",
      "credits_1000",
      "credits_2500",
      "pass_1",
    ]);

    const expected = {
      plus_monthly: "PROD_3O6gXglAzDRwyyh1SXv2xF",
      plus_yearly: "PROD_05Rc1F63o4TpLo3HDypd47",
      pro_monthly: "PROD_2JOvadxJBTw0EqD2CGjg6B",
      pro_yearly: "PROD_2cyVMZFgqQ3WLscEym6oDc",
      team_monthly: "PROD_3SdM6WBC6U7uR52YuMdIAQ",
      team_yearly: "PROD_1pKkcRvL7RoR7jYfTxHNC1",
      credits_1000: "PROD_4iP85k6BcPJmBttdIOrlY8",
      credits_2500: "PROD_5rA3yEIYNYas5O3z60HYcl",
      pass_1: "PROD_4tMz0rc6bRo5XF17sRCe0v",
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
    expect(skuForPlan("team", "yearly")).toBe("team_yearly");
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
    expect(BILLING_PRODUCTS.pass_1.kind).toBe("pass");
    expect(BILLING_PRODUCTS.pass_1.credits).toBeNull();
  });
});
