import "server-only";

import type { AuthUser } from "@/lib/auth/types";
import type { createWaffoClient } from "@/lib/billing/waffo";
import { getBillingProduct } from "@/lib/billing/products";

export const PASS_TEST_PURPOSE = "pass_test";

export interface PassTestPrice {
  currency: string;
  amount: string;
}

export interface PassTestProduct {
  id: string;
  name: string;
  prices: PassTestPrice[];
}

export class PassTestConfigurationError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export function isPassTestEnabled() {
  return process.env.ENABLE_WAFFO_PASS_TEST === "true";
}

export function getPassTestProductId() {
  return process.env.WAFFO_TEST_PASS_PRODUCT_ID?.trim() || null;
}

function values(name: string) {
  return new Set(
    (process.env[name] ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
}

export function isPassTestUserAuthorized(user: AuthUser) {
  if (values("WAFFO_PASS_TEST_USER_IDS").has(user.providerUserId)) return true;
  if (!user.email) return false;
  const email = user.email.toLowerCase();
  return new Set([...values("ADMIN_EMAILS")].map((value) => value.toLowerCase())).has(email);
}

type WaffoClient = NonNullable<ReturnType<typeof createWaffoClient>>;

interface CatalogProduct {
  id?: string;
  name?: string;
  status?: string;
  hasProdVersion?: boolean;
  billingPeriod?: string;
  prices?: Array<{
    currency?: string;
    priceInfo?: { amount?: string };
  }>;
}

interface CatalogResult {
  store?: { id?: string; status?: string };
  onetimeProducts?: CatalogProduct[];
  subscriptionProducts?: CatalogProduct[];
}

export async function loadPassTestProduct(client: WaffoClient): Promise<PassTestProduct> {
  const productId = getPassTestProductId();
  const storeId = process.env.WAFFO_STORE_ID?.trim();
  if (!productId || !storeId) throw new PassTestConfigurationError("TEST_PRODUCT_NOT_CONFIGURED");
  if (productId === getBillingProduct("pass_1").productId) {
    throw new PassTestConfigurationError("TEST_PRODUCT_MUST_BE_SEPARATE");
  }

  const result = await client.graphql.query<CatalogResult>({
    query: `query ($storeId: String!) {
      store(id: $storeId) { id status }
      onetimeProducts(storeId: $storeId) {
        id name status hasProdVersion
        prices { currency priceInfo { amount } }
      }
      subscriptionProducts(storeId: $storeId) { id billingPeriod status }
    }`,
    variables: { storeId },
  });
  if (result.errors?.length) throw new PassTestConfigurationError("TEST_PRODUCT_LOOKUP_FAILED");

  const store = result.data?.store;
  if (store?.id !== storeId || store.status?.toLowerCase() !== "active") {
    throw new PassTestConfigurationError("TEST_STORE_INVALID");
  }
  if ((result.data?.subscriptionProducts ?? []).some((product) => product.id === productId)) {
    throw new PassTestConfigurationError("TEST_PRODUCT_NOT_ONETIME");
  }
  const product = (result.data?.onetimeProducts ?? []).find((candidate) => candidate.id === productId);
  if (!product) throw new PassTestConfigurationError("TEST_PRODUCT_NOT_FOUND");
  if (product.status?.toLowerCase() !== "active" || product.hasProdVersion !== true) {
    throw new PassTestConfigurationError("TEST_PRODUCT_INACTIVE");
  }

  const prices = (product.prices ?? []).flatMap((price) => {
    const currency = price.currency?.trim().toUpperCase();
    const amount = price.priceInfo?.amount?.trim();
    return currency && amount && /^[A-Z]{3}$/.test(currency) && /^\d+(?:\.\d{1,2})?$/.test(amount)
      ? [{ currency, amount }]
      : [];
  });
  if (!prices.length) throw new PassTestConfigurationError("TEST_PRODUCT_HAS_NO_PRICE");
  return { id: productId, name: product.name?.trim() || "One-Time Pass test product", prices };
}

export function findPassTestPrice(product: PassTestProduct, currency: unknown) {
  if (typeof currency !== "string") return null;
  return product.prices.find((price) => price.currency === currency.trim().toUpperCase()) ?? null;
}

export function formatPassTestPrice(price: PassTestPrice) {
  if (price.currency === "CNY") return `¥${Number(price.amount).toFixed(2)}`;
  return `${price.currency} ${price.amount}`;
}
