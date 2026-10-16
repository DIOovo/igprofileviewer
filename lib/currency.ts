import type { BillingSku } from "@/lib/billing/products";

export type Currency = "USD" | "EUR";

export const CURRENCY_COOKIE_NAME = "scaninsta_currency";

/**
 * Eurozone members as of 2026 (21 countries). Bulgaria (BG) adopted the euro
 * on 1 January 2026, so it is included here. Country codes are ISO 3166-1
 * alpha-2, matching the `x-vercel-ip-country` geo header, and are stored
 * uppercased for a case-insensitive lookup.
 */
export const EUROZONE_COUNTRIES = new Set([
  "AT", // Austria
  "BE", // Belgium
  "BG", // Bulgaria
  "HR", // Croatia
  "CY", // Cyprus
  "DE", // Germany
  "EE", // Estonia
  "ES", // Spain
  "FI", // Finland
  "FR", // France
  "GR", // Greece
  "IE", // Ireland
  "IT", // Italy
  "LT", // Lithuania
  "LU", // Luxembourg
  "LV", // Latvia
  "MT", // Malta
  "NL", // Netherlands
  "PT", // Portugal
  "SI", // Slovenia
  "SK", // Slovakia
]);

export function currencySymbol(currency: Currency): string {
  return currency === "EUR" ? "€" : "$";
}

export const BILLING_PRICES = {
  plus_monthly: { USD: 9, EUR: 8.05 },
  plus_yearly: { USD: 90, EUR: 80.55 },
  pro_monthly: { USD: 29, EUR: 25.95 },
  pro_yearly: { USD: 290, EUR: 259.54 },
  team_monthly: { USD: 79, EUR: 70.7 },
  team_yearly: { USD: 790, EUR: 707.02 },
  credits_1000: { USD: 9, EUR: 8.05 },
  credits_2500: { USD: 19, EUR: 17 },
  pass_1: { USD: 2.99, EUR: 2.69 },
} as const satisfies Readonly<Record<BillingSku, Readonly<Record<Currency, number>>>>;

export function getBillingPrice(sku: BillingSku, currency: Currency): number {
  return BILLING_PRICES[sku][currency];
}

export function formatAmount(currency: Currency, amount: number): string {
  return currency === "EUR" ? amount.toFixed(2) : String(amount);
}

/** Formats a numeric amount with its currency symbol. EUR prices always show two decimals. */
export function formatPrice(currency: Currency, amount: number): string {
  return `${currencySymbol(currency)}${formatAmount(currency, amount)}`;
}

export function formatBillingPrice(sku: BillingSku, currency: Currency): string {
  return formatPrice(currency, getBillingPrice(sku, currency));
}

/** Normalizes a raw currency value to a supported currency, or null if invalid. */
export function normalizeCurrency(value: unknown): Currency | null {
  return value === "USD" || value === "EUR" ? value : null;
}
