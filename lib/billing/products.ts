/**
 * Central billing SKU configuration.
 *
 * Waffo product IDs live only here on the server boundary. The browser sends a
 * `sku` string and never a product ID, amount, plan name, or credit count — the
 * authoritative mapping back to a Waffo product happens exclusively in the
 * checkout API route via `getBillingProduct`.
 */

export type BillingSku =
  | "plus_monthly"
  | "plus_yearly"
  | "pro_monthly"
  | "pro_yearly"
  | "team_monthly"
  | "team_yearly"
  | "credits_1000"
  | "credits_2500"
  | "pass_1";

export type BillingInterval = "monthly" | "yearly";

export interface BillingProduct {
  sku: BillingSku;
  productId: string;
  kind: "subscription" | "credits" | "pass";
  plan: "plus" | "pro" | "team" | null;
  billingInterval: BillingInterval | null;
  credits: number | null;
}

export const BILLING_PRODUCTS: Record<BillingSku, BillingProduct> = {
  plus_monthly: {
    sku: "plus_monthly",
    productId: "PROD_3O6gXglAzDRwyyh1SXv2xF",
    kind: "subscription",
    plan: "plus",
    billingInterval: "monthly",
    credits: null,
  },
  plus_yearly: {
    sku: "plus_yearly",
    productId: "PROD_05Rc1F63o4TpLo3HDypd47",
    kind: "subscription",
    plan: "plus",
    billingInterval: "yearly",
    credits: null,
  },
  pro_monthly: {
    sku: "pro_monthly",
    productId: "PROD_2JOvadxJBTw0EqD2CGjg6B",
    kind: "subscription",
    plan: "pro",
    billingInterval: "monthly",
    credits: null,
  },
  pro_yearly: {
    sku: "pro_yearly",
    productId: "PROD_2cyVMZFgqQ3WLscEym6oDc",
    kind: "subscription",
    plan: "pro",
    billingInterval: "yearly",
    credits: null,
  },
  team_monthly: {
    sku: "team_monthly",
    productId: "PROD_3SdM6WBC6U7uR52YuMdIAQ",
    kind: "subscription",
    plan: "team",
    billingInterval: "monthly",
    credits: null,
  },
  team_yearly: {
    sku: "team_yearly",
    productId: "PROD_1pKkcRvL7RoR7jYfTxHNC1",
    kind: "subscription",
    plan: "team",
    billingInterval: "yearly",
    credits: null,
  },
  credits_1000: {
    sku: "credits_1000",
    productId: "PROD_4iP85k6BcPJmBttdIOrlY8",
    kind: "credits",
    plan: null,
    billingInterval: null,
    credits: 1_000,
  },
  credits_2500: {
    sku: "credits_2500",
    productId: "PROD_5rA3yEIYNYas5O3z60HYcl",
    kind: "credits",
    plan: null,
    billingInterval: null,
    credits: 2_500,
  },
  pass_1: {
    sku: "pass_1",
    productId:
      process.env.WAFFO_PRODUCT_PASS_1?.trim()
      || "PROD_4tMz0rc6bRo5XF17sRCe0v",
    kind: "pass",
    plan: null,
    billingInterval: null,
    credits: null,
  },
};

export const BILLING_SKUS = Object.keys(BILLING_PRODUCTS) as BillingSku[];

export function isBillingSku(value: unknown): value is BillingSku {
  return typeof value === "string" && value in BILLING_PRODUCTS;
}

export function getBillingProduct(sku: BillingSku): BillingProduct {
  return BILLING_PRODUCTS[sku];
}

/** Maps a paid plan plus the selected billing period to its checkout SKU. */
export function skuForPlan(
  plan: "plus" | "pro" | "team",
  period: BillingInterval,
): BillingSku | null {
  return period === "yearly" ? `${plan}_yearly` : `${plan}_monthly`;
}

/** Maps a credit pack size back to its checkout SKU, or null for unknown sizes. */
export function skuForCreditPack(credits: number): BillingSku | null {
  if (credits === 1_000) return "credits_1000";
  if (credits === 2_500) return "credits_2500";
  return null;
}
