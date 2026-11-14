import "server-only";
import type DodoPayments from "dodopayments";
import type { DatabaseClient } from "@/lib/db";
import { dodoProductId } from "./dodo";
import { BILLING_PRODUCTS, getBillingProduct, isBillingSku, type BillingSku } from "./products";
import { recordPurchaseConversion } from "./purchase-conversion";
import { majorAmount, reportVerifiedPayment } from "./pvuv";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Metadata = Record<string, unknown>;

function identity(metadata: Metadata, productId: string) {
  const { account_id: accountId, intent_id: intentId, sku } = metadata;
  if (typeof accountId !== "string" || !UUID.test(accountId)
    || typeof intentId !== "string" || !UUID.test(intentId)
    || !isBillingSku(sku) || sku === "pass_1" || dodoProductId(sku) !== productId) {
    throw new Error("DODO_IDENTITY_OR_PRODUCT_MISMATCH");
  }
  return { accountId, intentId, sku };
}

// One Dodo business can send notifications for multiple sites. Only ignore an
// authoritative foreign product when it carries none of our identity markers.
// A broken ScanInsta order must still fail and retry rather than lose fulfillment.
function isForeignProduct(productId: string, metadata: Metadata | null | undefined) {
  if (typeof productId !== "string" || !productId) throw new Error("DODO_INVALID_PRODUCT");
  const configured = Object.keys(BILLING_PRODUCTS)
    .filter((sku) => sku !== "pass_1")
    .map((sku) => process.env[`DODO_PRODUCT_${sku.toUpperCase()}`]?.trim())
    .filter((id): id is string => Boolean(id));
  if (!configured.length) throw new Error("DODO_PRODUCT_NOT_CONFIGURED");
  return !configured.includes(productId)
    && !["account_id", "intent_id", "sku"].some((key) => metadata && key in metadata);
}

export async function processDodoWebhook(
  db: DatabaseClient, client: DodoPayments,
  eventId: string, event: { type: string; data: unknown },
): Promise<string> {
  const data = event.data as { payment_id?: string; subscription_id?: string };
  let params: unknown[];
  let checkoutSessionId: string | null = null;
  let paidSku: BillingSku | undefined;
  let positivePayment = false;
  let analyticsPayment: { amount: number; currency: string; renewal: boolean; sku: string } | undefined;
  if (event.type === "payment.succeeded") {
    if (!data?.payment_id) throw new Error("DODO_PAYMENT_REQUIRED");
    // Read authoritative data rather than trusting redirect query parameters.
    const payment = await client.payments.retrieve(data.payment_id);
    if (payment.status !== "succeeded" || payment.payment_id !== data.payment_id
      || payment.is_update_payment_method || payment.business_id !== process.env.DODO_PAYMENTS_BUSINESS_ID?.trim()) {
      throw new Error("DODO_PAYMENT_NOT_SUCCEEDED");
    }
    const periods = payment.service_periods ?? [];
    positivePayment = Number.isInteger(payment.total_amount) && payment.total_amount > 0;
    checkoutSessionId = payment.checkout_session_id ?? null;
    if (periods.length > 1) throw new Error("DODO_MULTI_SUBSCRIPTION_UNSUPPORTED");
    const period = periods[0];
    if (period) {
      const sub = await client.subscriptions.retrieve(period.subscription_id);
      if (isForeignProduct(sub.product_id, sub.metadata) && isForeignProduct(sub.product_id, payment.metadata)) return "ignored";
      const who = identity(sub.metadata, sub.product_id);
      if (payment.charge_type === "new") paidSku = who.sku;
      const product = getBillingProduct(who.sku);
      if (product.kind !== "subscription" || sub.subscription_id !== period.subscription_id || sub.quantity !== 1 || sub.payment_frequency_count !== 1
        || sub.payment_frequency_interval !== (product.billingInterval === "yearly" ? "Year" : "Month")
        || !/^1(?:\.0+)?$/.test(period.proration_factor) || !["new", "renewal"].includes(payment.charge_type ?? "")) {
        throw new Error("DODO_SUBSCRIPTION_PERIOD_UNSUPPORTED");
      }
      // A payment and its subscription must point to the same server-created intent.
      const paidWho = identity(payment.metadata, sub.product_id);
      if (paidWho.accountId !== who.accountId || paidWho.intentId !== who.intentId || paidWho.sku !== who.sku) {
        throw new Error("DODO_PAYMENT_OWNER_MISMATCH");
      }
      const amount = majorAmount(payment.total_amount, payment.currency);
      if (amount !== undefined) analyticsPayment = { amount, currency: payment.currency, renewal: payment.charge_type === "renewal", sku: who.sku };
      const currentStatus = ({ active: "active", past_due: "active", on_hold: "paused",
        paused: "paused", cancelled: "canceled", expired: "expired", failed: "canceled" } as Record<string, string>)[sub.status];
      if (!currentStatus) throw new Error("DODO_SUBSCRIPTION_NOT_READY");
      params = [eventId, "payment.succeeded", who.accountId, who.intentId, sub.product_id,
        payment.payment_id, sub.subscription_id, period.starts_at, period.ends_at, currentStatus];
    } else {
      if (payment.charge_type || (payment.subscription_ids ?? []).length) {
        // Usage-only charges or zero-value setup payments do not buy a new period.
        return "ignored";
      }
      const cart = payment.product_cart;
      if (!cart || cart.length !== 1 || cart[0]!.quantity !== 1) throw new Error("DODO_INVALID_CART");
      const productId = cart[0]!.product_id;
      if (isForeignProduct(productId, payment.metadata)) return "ignored";
      const who = identity(payment.metadata, productId);
      const amount = majorAmount(payment.total_amount, payment.currency);
      if (amount !== undefined) analyticsPayment = { amount, currency: payment.currency, renewal: false, sku: who.sku };
      paidSku = who.sku;
      if (getBillingProduct(who.sku).kind !== "credits") throw new Error("DODO_INVALID_PACK");
      params = [eventId, "payment.succeeded", who.accountId, who.intentId, productId,
        payment.payment_id, null, null, null, null];
    }
  } else if (event.type.startsWith("subscription.")) {
    if (!data?.subscription_id) throw new Error("DODO_SUBSCRIPTION_REQUIRED");
    const sub = await client.subscriptions.retrieve(data.subscription_id);
    if (isForeignProduct(sub.product_id, sub.metadata)) return "ignored";
    const who = identity(sub.metadata, sub.product_id);
    const status = ({ active: "active", on_hold: "paused", paused: "paused",
      cancelled: "canceled", expired: "expired", failed: "canceled" } as Record<string, string>)[sub.status];
    // past_due keeps paid access during Dodo's grace period. Never grant on
    // active/renewed events: payment.succeeded is the sole financial trigger.
    if (!status) return "ignored";
    params = [eventId, "subscription.status", who.accountId, who.intentId, sub.product_id,
      null, sub.subscription_id, null, null, status];
  } else {
    return "ignored";
  }
  if (params[1] === "payment.succeeded") {
    // Metadata alone is not a purchase authorization: static payment links can
    // carry metadata too. Bind first payments to our persisted session; renewals
    // must belong to a subscription already fulfilled for the same account/intent.
    const [binding] = await db.query<{ trusted: boolean }>(
      `select exists(select 1 from public.dodo_checkout_intents i
       where i.account_id=$1::uuid and i.intent_id=$2::uuid and i.product_id=$3
       and ((i.session_id is not null and i.session_id=$4) or
         ($5::text is not null and exists(select 1 from public.dodo_payment_fulfillments f
          where f.account_id=i.account_id and f.intent_id=i.intent_id and f.subscription_id=$5)))) as trusted`,
      [params[2], params[3], params[4], checkoutSessionId, params[6]],
    );
    if (!binding?.trusted) throw new Error("DODO_UNTRUSTED_CHECKOUT_SESSION");
  }
  const rows = await db.query<{ outcome: string }>(
    `select public.process_dodo_webhook_event($1,$2,$3::uuid,$4::uuid,$5,$6,$7,$8::timestamptz,$9::timestamptz,$10) as outcome`, params,
  );
  if (!rows[0]?.outcome) throw new Error("DODO_EMPTY_FULFILLMENT");
  if (analyticsPayment && process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode"
    && ["fulfilled", "duplicate"].includes(rows[0].outcome)) {
    await reportVerifiedPayment(db, {
      provider: "dodo", accountId: String(params[2]), paymentId: String(params[5]),
      ...analyticsPayment,
    });
  }
  if (positivePayment && paidSku && ["fulfilled", "duplicate"].includes(rows[0].outcome)) {
    await recordPurchaseConversion(db, {
      provider: "dodo", eventId, sku: paidSku, accountId: String(params[2]),
      intentId: String(params[3]), paymentId: String(params[5]),
    });
  }
  return rows[0].outcome;
}
