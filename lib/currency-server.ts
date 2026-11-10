import "server-only";

import { cookies, headers } from "next/headers";
import { billingProvider } from "@/lib/billing/provider";
import {
  CURRENCY_COOKIE_NAME,
  EUROZONE_COUNTRIES,
  normalizeCurrency,
  type Currency,
} from "@/lib/currency";

/**
 * Resolves the active currency for the current request.
 *
 * Priority: user's manual cookie selection -> locale-based default (EN -> USD)
 * -> Vercel geo country header (eurozone -> EUR) -> USD default. Runs entirely
 * server-side and never relies on a third-party GeoIP service.
 *
 * Both `cookies()` and `headers()` throw outside a request scope (static
 * generation, tests), so each lookup is guarded to fall back to USD.
 */
export async function resolveCurrency(locale?: string): Promise<Currency> {
  // Dodo converts the USD base price at checkout. The old fixed Waffo EUR
  // amounts are not quotes for Dodo purchases.
  if (billingProvider() === "dodo") return "USD";
  try {
    const cookieStore = await cookies();
    const fromCookie = normalizeCurrency(cookieStore.get(CURRENCY_COOKIE_NAME)?.value);
    if (fromCookie) return fromCookie;
  } catch {
    // No request context — fall through to locale/geo detection.
  }

  if (locale === "en") {
    return "USD";
  }

  try {
    const headersList = await headers();
    const country = headersList.get("x-vercel-ip-country");
    if (country && EUROZONE_COUNTRIES.has(country.toUpperCase())) {
      return "EUR";
    }
  } catch {
    // No request context — fall through to the default.
  }

  return "USD";
}
