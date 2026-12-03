import "server-only";

import { ErrorLayer, WaffoPancakeError } from "@waffo/pancake-ts";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { createWaffoClient } from "@/lib/billing/waffo";
import { getBillingProduct, isBillingSku } from "@/lib/billing/products";
import { normalizeCurrency, type Currency } from "@/lib/currency";
import { createDatabaseFromEnv } from "@/lib/db";
import { ensureAppUser } from "@/lib/db/entitlements";
import { localeForPath, localizedPath, normalizeToolReturnTo } from "@/lib/auth/paths";
import { billingProvider } from "@/lib/billing/provider";
import { createDodoCheckout } from "@/lib/billing/dodo-checkout";

function error(code: string, status: number) {
  return NextResponse.json({ error: { code } }, { status });
}

const INTENT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const WAFFO_ERROR_LAYERS = new Set<string>(Object.values(ErrorLayer));

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("INVALID_SKU", 400);
  }

  const requestBody = body && typeof body === "object"
    ? body as { sku?: unknown; intentId?: unknown; currency?: unknown; returnTo?: unknown; locale?: unknown }
    : {};
  const sku = requestBody.sku;
  if (!isBillingSku(sku)) {
    return error("INVALID_SKU", 400);
  }
  if (typeof requestBody.intentId !== "string" || !INTENT_ID_RE.test(requestBody.intentId)) {
    return error("INVALID_INTENT", 400);
  }
  const intentId = requestBody.intentId;
  let currency: Currency = "USD";
  if (Object.prototype.hasOwnProperty.call(requestBody, "currency")) {
    const requestedCurrency = normalizeCurrency(requestBody.currency);
    if (!requestedCurrency) {
      return error("INVALID_CURRENCY", 400);
    }
    currency = requestedCurrency;
  }

  const user = await getCurrentUser();
  if (!user) {
    return error("AUTH_REQUIRED", 401);
  }

  const db = createDatabaseFromEnv();
  if (!db) {
    return error("CHECKOUT_CREATE_FAILED", 500);
  }

  let buyerIdentity: string;
  try {
    buyerIdentity = await ensureAppUser(db, user);
  } catch (cause) {
    console.error("[billing:checkout] failed to resolve app user", { sku });
    return error("CHECKOUT_CREATE_FAILED", 500);
  }

  const product = getBillingProduct(sku);
  const appUrl = process.env.APP_URL?.trim();
  try {
    if (billingProvider() === "dodo") {
      if (sku === "pass_1") return error("PRODUCT_UNAVAILABLE", 400);
      if (!appUrl) return error("CHECKOUT_CREATE_FAILED", 500);
      const origin = new URL(appUrl);
      if (origin.pathname !== "/" || origin.search || origin.hash || origin.username || origin.password
        || (origin.protocol !== "https:" && !(origin.protocol === "http:" && origin.hostname === "localhost"))) {
        return error("CHECKOUT_CREATE_FAILED", 500);
      }
      const locale = typeof requestBody.locale === "string"
        && ["en", "de", "fr", "pt-br", "es"].includes(requestBody.locale) ? requestBody.locale : "en";
      const checkoutUrl = await createDodoCheckout(db, {
        accountId: buyerIdentity, intentId, sku, currency, email: user.email ?? undefined,
        appUrl: origin.origin, locale,
      });
      return NextResponse.json({ checkoutUrl });
    }
  } catch (cause) {
    const pending = cause instanceof Error && cause.message === "CHECKOUT_INTENT_PENDING_OR_EXPIRED";
    console.error("[billing:dodo] checkout failed", { sku });
    return error(pending ? "CHECKOUT_PENDING" : "CHECKOUT_CREATE_FAILED", pending ? 409 : 500);
  }
  const client = createWaffoClient();
  if (!client) {
    console.error("[billing:checkout] Waffo client not configured", { sku, currency });
    return error("CHECKOUT_CREATE_FAILED", 500);
  }
  const requestedReturnTo = requestBody.returnTo;
  const returnLocale = typeof requestedReturnTo === "string"
    ? localeForPath(requestedReturnTo)
    : "en";
  const passReturnTo = normalizeToolReturnTo(requestedReturnTo, returnLocale);
  const successPath = sku === "pass_1"
    ? localizedPath(returnLocale, "/billing/success")
    : "/billing/success";
  const successQuery = sku === "pass_1"
    ? `?${new URLSearchParams({ purchase: "pass", intentId, returnTo: passReturnTo })}`
    : `?${new URLSearchParams({ provider: "waffo", intentId })}`;
  const successUrl = appUrl
    ? `${appUrl.replace(/\/+$/, "")}${successPath}${successQuery}`
    : undefined;
  const orderMerchantExternalId = `${buyerIdentity}:${intentId}`;
  const idempotencyKey = `scaninsta_checkout_${buyerIdentity}_${sku}_${intentId}`;

  try {
    const result = await client.checkout.authenticated.create(
      {
        productId: product.productId,
        currency,
        buyerIdentity,
        buyerEmail: user.email ?? undefined,
        successUrl,
        orderMerchantExternalId,
        // The webhook carries no productId; the SKU is the server-side key the
        // fulfillment handler maps back through lib/billing/products.
        metadata: { sku },
      },
      { idempotencyKey },
    );
    return NextResponse.json({ checkoutUrl: result.checkoutUrl });
  } catch (cause) {
    const status =
      cause && typeof cause === "object" && "status" in cause && typeof cause.status === "number"
        ? cause.status
        : undefined;
    const layer = cause instanceof WaffoPancakeError ? cause.errors[0]?.layer : undefined;
    console.error("[billing:checkout] create checkout session failed", {
      sku, currency, status,
      ...(layer && WAFFO_ERROR_LAYERS.has(layer) ? { layer } : {}),
    });
    return error("CHECKOUT_CREATE_FAILED", 500);
  }
}
