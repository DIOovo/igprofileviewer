import "server-only";

import { NextResponse } from "next/server";
import { locales } from "@/i18n/config";
import { localizedPath } from "@/lib/auth/paths";
import { getCurrentUser } from "@/lib/auth/server";
import {
  findPassTestPrice,
  isPassTestEnabled,
  isPassTestUserAuthorized,
  loadPassTestProduct,
  PASS_TEST_PURPOSE,
} from "@/lib/billing/pass-test";
import { createWaffoClient } from "@/lib/billing/waffo";
import { createDatabaseFromEnv } from "@/lib/db";
import { ensureAppUser } from "@/lib/db/entitlements";
import {
  checkPassTestDatabase,
  createPassTestIntent,
  markPassTestCheckoutCreated,
} from "@/lib/db/pass-test";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function error(code: string, status: number) {
  return NextResponse.json({ error: { code } }, { status });
}

export async function POST(request: Request) {
  if (!isPassTestEnabled()) return error("PASS_TEST_DISABLED", 404);

  const user = await getCurrentUser();
  if (!user) return error("AUTH_REQUIRED", 401);
  if (!isPassTestUserAuthorized(user)) return error("NOT_FOUND", 404);

  const body = await request.json().catch(() => null) as {
    intentId?: unknown;
    currency?: unknown;
    locale?: unknown;
    productId?: unknown;
    amount?: unknown;
  } | null;
  if (
    !body
    || typeof body.intentId !== "string"
    || !UUID_V4.test(body.intentId)
    || typeof body.currency !== "string"
    || Object.prototype.hasOwnProperty.call(body, "productId")
    || Object.prototype.hasOwnProperty.call(body, "amount")
  ) return error("INVALID_REQUEST", 400);

  const db = createDatabaseFromEnv();
  const client = createWaffoClient();
  if (!db || !client || !(await checkPassTestDatabase(db))) {
    return error("PASS_TEST_DATABASE_NOT_READY", 503);
  }

  try {
    const product = await loadPassTestProduct(client);
    const price = findPassTestPrice(product, body.currency);
    if (!price) return error("TEST_CURRENCY_NOT_CONFIGURED", 400);

    const accountId = await ensureAppUser(db, user);
    const externalId = `pass-test:${accountId}:${body.intentId}`;
    await createPassTestIntent(db, {
      intentId: body.intentId,
      externalId,
      buyerIdentity: accountId,
      buyerEmail: user.email,
      productId: product.id,
      amount: price.amount,
      currency: price.currency,
    });

    const locale = typeof body.locale === "string" && locales.includes(body.locale as typeof locales[number])
      ? body.locale
      : "en";
    const appUrl = process.env.APP_URL?.trim()?.replace(/\/+$/, "");
    if (!appUrl) return error("PASS_TEST_NOT_CONFIGURED", 503);
    const returnPath = localizedPath(locale, "/pass-test");
    const successUrl = `${appUrl}${returnPath}?payment=returned&intentId=${body.intentId}`;
    const result = await client.checkout.authenticated.create({
      productId: product.id,
      currency: price.currency,
      buyerIdentity: accountId,
      buyerEmail: user.email ?? undefined,
      successUrl,
      orderMerchantExternalId: externalId,
      metadata: {
        sku: "pass_1",
        billingPurpose: PASS_TEST_PURPOSE,
        testIntentId: body.intentId,
      },
    }, { idempotencyKey: `scaninsta_pass_test_${accountId}_${body.intentId}` });
    await markPassTestCheckoutCreated(db, body.intentId, result.sessionId);
    return NextResponse.json({ checkoutUrl: result.checkoutUrl });
  } catch (cause) {
    const code = cause instanceof Error && cause.message.startsWith("TEST_")
      ? cause.message
      : "PASS_TEST_CHECKOUT_FAILED";
    console.error("[billing:pass-test] checkout failed", { code });
    return error(code, code.startsWith("TEST_") ? 503 : 500);
  }
}
