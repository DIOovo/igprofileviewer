import "server-only";

import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { createWaffoClient } from "@/lib/billing/waffo";
import { getBillingProduct, isBillingSku } from "@/lib/billing/products";
import { createDatabaseFromEnv } from "@/lib/db";
import { ensureAppUser } from "@/lib/db/entitlements";

function error(code: string, status: number) {
  return NextResponse.json({ error: { code } }, { status });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("INVALID_SKU", 400);
  }

  const sku = body && typeof body === "object" ? (body as { sku?: unknown }).sku : undefined;
  if (!isBillingSku(sku)) {
    return error("INVALID_SKU", 400);
  }

  const user = await getCurrentUser();
  if (!user) {
    return error("AUTH_REQUIRED", 401);
  }

  const db = createDatabaseFromEnv();
  if (!db) {
    return error("CHECKOUT_CREATE_FAILED", 500);
  }

  const client = createWaffoClient();
  if (!client) {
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
  const successUrl = appUrl ? `${appUrl.replace(/\/+$/, "")}/billing/success` : undefined;
  const orderMerchantExternalId = randomUUID();

  try {
    const result = await client.checkout.authenticated.create({
      productId: product.productId,
      currency: "USD",
      buyerIdentity,
      buyerEmail: user.email ?? undefined,
      successUrl,
      orderMerchantExternalId,
      // The webhook carries no productId; the SKU is the server-side key the
      // fulfillment handler maps back through lib/billing/products.
      metadata: { sku },
    });
    return NextResponse.json({ checkoutUrl: result.checkoutUrl });
  } catch (cause) {
    const status =
      cause && typeof cause === "object" && "status" in cause
        ? (cause as { status: unknown }).status
        : undefined;
    console.error("[billing:checkout] create checkout session failed", { sku, status });
    return error("CHECKOUT_CREATE_FAILED", 500);
  }
}