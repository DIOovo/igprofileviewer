import "server-only";
import type { DatabaseClient } from "@/lib/db";
import type { Currency } from "@/lib/currency";
import type { BillingSku } from "./products";
import { createDodoClient, dodoProductId } from "./dodo";

export async function createDodoCheckout(db: DatabaseClient, input: {
  accountId: string; intentId: string; sku: BillingSku; currency: Currency;
  email?: string; appUrl: string; locale: string;
}): Promise<string> {
  if (!process.env.DODO_PAYMENTS_BUSINESS_ID?.trim() || !process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim()) {
    throw new Error("DODO_FULFILLMENT_NOT_CONFIGURED");
  }
  const productId = dodoProductId(input.sku);
  const client = createDodoClient();
  const inserted = await db.query(
    `insert into public.dodo_checkout_intents (account_id, intent_id, sku, product_id, currency)
     values ($1::uuid,$2::uuid,$3,$4,$5) on conflict (account_id,intent_id) do nothing returning intent_id`,
    [input.accountId, input.intentId, input.sku, productId, input.currency],
  );
  if (!inserted.length) {
    const [existing] = await db.query<{
      sku: string; product_id: string; currency: string; checkout_url: string | null; created_at: string;
    }>(`select sku, product_id, currency, checkout_url, created_at from public.dodo_checkout_intents
        where account_id=$1::uuid and intent_id=$2::uuid`, [input.accountId, input.intentId]);
    if (!existing || existing.sku !== input.sku || existing.currency !== input.currency || existing.product_id !== productId) {
      throw new Error("CHECKOUT_INTENT_MISMATCH");
    }
    if (existing.checkout_url && Date.now() - new Date(existing.created_at).getTime() < 23 * 60 * 60 * 1000) {
      return existing.checkout_url;
    }
    // Never reclaim a timed-out creation: the provider may already have created
    // the session. No automatic second POST for an uncertain result.
    throw new Error("CHECKOUT_INTENT_PENDING_OR_EXPIRED");
  }
  const prefix = input.locale === "en" ? "" : `/${input.locale}`;
  const query = new URLSearchParams({ provider: "dodo", intentId: input.intentId });
  const session = await client.checkoutSessions.create({
    product_cart: [{ product_id: productId, quantity: 1 }],
    ...(input.email ? { customer: { email: input.email } } : {}),
    feature_flags: { single_page: true, allow_phone_number_collection: false },
    minimal_address: true,
    // Leave billing_currency unset so Dodo applies its adaptive currency rules.
    metadata: { account_id: input.accountId, intent_id: input.intentId, sku: input.sku },
    return_url: `${input.appUrl}${prefix}/billing/success?${query}`,
    cancel_url: `${input.appUrl}${prefix}/pricing`,
    customization: { force_language: input.locale === "pt-br" ? "pt" : input.locale },
  });
  if (!session.checkout_url || !session.session_id) throw new Error("DODO_INVALID_CHECKOUT");
  const url = new URL(session.checkout_url);
  const expectedHost = process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode"
    ? "checkout.dodopayments.com" : "test.checkout.dodopayments.com";
  if (url.protocol !== "https:" || url.hostname !== expectedHost) throw new Error("DODO_INVALID_CHECKOUT_URL");
  await db.query(`update public.dodo_checkout_intents set session_id=$3, checkout_url=$4
    where account_id=$1::uuid and intent_id=$2::uuid`,
  [input.accountId, input.intentId, session.session_id, session.checkout_url]);
  return session.checkout_url;
}
