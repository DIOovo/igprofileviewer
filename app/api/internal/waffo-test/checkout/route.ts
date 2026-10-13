import "server-only";

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { isAdmin } from "@/lib/auth/admin";
import { createWaffoClient } from "@/lib/billing/waffo";
import { createDatabaseFromEnv } from "@/lib/db";
import { ensureAppUser } from "@/lib/db/entitlements";

const TEST_PRODUCT_ID = "PROD_6PdCbeqMVmtVJZTttNvYzv";

function error(code: string, status: number) {
  return NextResponse.json({ error: { code } }, { status });
}

const INTENT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return error("AUTH_REQUIRED", 401);
  if (!isAdmin(user.email)) return error("FORBIDDEN", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("INVALID_INTENT", 400);
  }

  const requestBody = body && typeof body === "object"
    ? body as { intentId?: unknown }
    : {};
  if (typeof requestBody.intentId !== "string" || !INTENT_ID_RE.test(requestBody.intentId)) {
    return error("INVALID_INTENT", 400);
  }
  const intentId = requestBody.intentId;

  const db = createDatabaseFromEnv();
  if (!db) return error("CHECKOUT_CREATE_FAILED", 500);

  const client = createWaffoClient();
  if (!client) return error("CHECKOUT_CREATE_FAILED", 500);

  let buyerIdentity: string;
  try {
    buyerIdentity = await ensureAppUser(db, user);
  } catch {
    return error("CHECKOUT_CREATE_FAILED", 500);
  }

  const orderMerchantExternalId = `${buyerIdentity}:test:${intentId}`;

  // Pre-register the test order so the webhook handler can cross-reference.
  // If this insert fails (e.g. duplicate intent_id), the checkout is rejected.
  try {
    await db.query(
      `insert into public.waffo_test_orders (
         intent_id, order_merchant_external_id, buyer_identity, buyer_email,
         amount, currency, status
       ) values ($1::uuid, $2, $3, $4, '1.00', 'CNY', 'pending')
       on conflict (intent_id) do nothing`,
      [intentId, orderMerchantExternalId, buyerIdentity, user.email],
    );
    const [check] = await db.query<{ id: number }>(
      `select id from public.waffo_test_orders where intent_id = $1::uuid`,
      [intentId],
    );
    if (!check) return error("TEST_ORDER_REGISTER_FAILED", 500);
  } catch {
    return error("TEST_ORDER_REGISTER_FAILED", 500);
  }

  const appUrl = process.env.APP_URL?.trim();
  const successUrl = appUrl
    ? `${appUrl.replace(/\/+$/, "")}/internal/waffo-test`
    : undefined;
  const idempotencyKey = `scaninsta_test_${buyerIdentity}_${intentId}`;

  try {
    const result = await client.checkout.authenticated.create(
      {
        productId: TEST_PRODUCT_ID,
        currency: "CNY",
        buyerIdentity,
        buyerEmail: user.email ?? undefined,
        successUrl,
        orderMerchantExternalId,
        metadata: {
          test: "true",
          intentId,
          amount: "1.00",
          currency: "CNY",
          buyerEmail: user.email ?? "unknown",
        },
      },
      { idempotencyKey },
    );
    return NextResponse.json({ checkoutUrl: result.checkoutUrl });
  } catch (cause) {
    const status =
      cause && typeof cause === "object" && "status" in cause
        ? (cause as { status: unknown }).status
        : undefined;
    console.error("[billing:test-checkout] create failed", { status });
    return error("CHECKOUT_CREATE_FAILED", 500);
  }
}
