import { describe, expect, it } from "vitest";
import {
  BILLING_PRICES,
  formatBillingPrice,
  getBillingPrice,
} from "./currency";

describe("billing currency prices", () => {
  it("keeps all eight USD prices unchanged", () => {
    expect(Object.fromEntries(
      Object.entries(BILLING_PRICES).map(([sku, prices]) => [sku, prices.USD]),
    )).toEqual({
      plus_monthly: 9,
      plus_yearly: 90,
      pro_monthly: 29,
      pro_yearly: 290,
      team_monthly: 79,
      team_yearly: 790,
      credits_1000: 9,
      credits_2500: 19,
    });
  });

  it("uses the fixed Waffo EUR price for every SKU", () => {
    expect(Object.fromEntries(
      Object.entries(BILLING_PRICES).map(([sku, prices]) => [sku, prices.EUR]),
    )).toEqual({
      plus_monthly: 8.05,
      plus_yearly: 80.55,
      pro_monthly: 25.95,
      pro_yearly: 259.54,
      team_monthly: 70.7,
      team_yearly: 707.02,
      credits_1000: 8.05,
      credits_2500: 17,
    });
  });

  it("formats EUR with two decimals while preserving legacy USD display", () => {
    expect(formatBillingPrice("credits_2500", "EUR")).toBe("€17.00");
    expect(formatBillingPrice("team_monthly", "EUR")).toBe("€70.70");
    expect(formatBillingPrice("credits_2500", "USD")).toBe("$19");
    expect(getBillingPrice("plus_yearly", "EUR")).toBe(80.55);
  });
});
