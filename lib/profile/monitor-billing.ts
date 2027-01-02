import "server-only";

import { TaxCategory } from "@waffo/pancake-ts";
import { profileMonitorSetupPath } from "@/lib/auth/paths";
import { createWaffoClient } from "@/lib/billing/waffo";
import type { DatabaseClient } from "@/lib/db";
import type { Locale } from "@/i18n/config";
import { site } from "@/lib/site";

export const MONITOR_BILLING_PURPOSE = "profile_monitor_monthly";
const CHECKOUT_PREFIX = "scaninsta-monitor:";
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export function monitorProductId() {
  return process.env.WAFFO_PRODUCT_PROFILE_MONITOR_MONTHLY?.trim();
}

export function monitorCheckoutEnabled() {
  return Boolean(monitorProductId() && process.env.WAFFO_MERCHANT_ID && process.env.WAFFO_PRIVATE_KEY);
}

export function monitorCustomerId(applicationId: string) {
  return `${CHECKOUT_PREFIX}${applicationId}`;
}

export async function startMonitorCheckout(db: DatabaseClient, email: string, locale: Locale) {
  const client = createWaffoClient();
  const productId = monitorProductId();
  if (!client || !productId) return { state: "unavailable" } as const;
  const [reservation] = await db.query<{ application_id: string; checkout_id: string; state: "checkout" | "pending" | "manage" }>(
    "select * from public.reserve_profile_monitor_checkout($1, $2)", [email, productId],
  );
  if (!reservation) return { state: "ineligible" } as const;
  if (reservation.state !== "checkout") return { state: reservation.state } as const;

  const { checkoutUrl } = await client.checkout.authenticated.create({
    productId,
    currency: "USD",
    priceSnapshot: { amount: "5.99", taxCategory: TaxCategory.SaaS },
    withTrial: false,
    buyerIdentity: monitorCustomerId(reservation.application_id),
    buyerEmail: email,
    expiresInSeconds: 15 * 60,
    successUrl: new URL(`${profileMonitorSetupPath(locale)}&checkout=returned`, site.url).toString(),
    orderMerchantExternalId: `${CHECKOUT_PREFIX}${reservation.checkout_id}`,
    metadata: { billingPurpose: MONITOR_BILLING_PURPOSE },
  }, { idempotencyKey: `scaninsta_monitor_${reservation.checkout_id}` });
  return { state: "checkout", checkoutUrl } as const;
}

export type MonitorWebhook = {
  id: string;
  timestamp?: string;
  eventId?: string;
  eventType: string;
  mode?: string;
  data: {
    orderId?: string;
    orderMetadata?: Record<string, string>;
    productMetadata?: Record<string, string>;
    merchantProvidedBuyerIdentity?: string;
    orderMerchantExternalId?: string;
    orderStatus?: string;
    billingPeriod?: string;
    currency?: string;
    chargedAmount?: string;
    refundedAmount?: string;
    paymentStatus?: string;
    refundStatus?: string;
    paymentId?: string;
    currentPeriodEnd?: string;
    currentPeriodStart?: string;
  };
};

export function isMonitorWebhook(event: MonitorWebhook) {
  return event.data?.orderMetadata?.billingPurpose === MONITOR_BILLING_PURPOSE
    || event.data?.productMetadata?.scaninstaPurpose === MONITOR_BILLING_PURPOSE
    || event.data?.orderMerchantExternalId?.startsWith(CHECKOUT_PREFIX) === true;
}

const PAID_EVENTS = new Set(["subscription.activated", "subscription.renewed", "subscription.recovered"]);
const STATUS_EVENTS = new Map([
  ["subscription.canceling", "canceling"],
  ["subscription.canceled", "canceled"],
  ["subscription.past_due", "past_due"],
  ["subscription.uncanceled", "active"],
]);

export async function processMonitorWebhook(db: DatabaseClient, event: MonitorWebhook) {
  if (event.mode !== "prod" && process.env.SCANINSTA_DEPLOYMENT_ENV === "production") return "ignored";
  const paid = PAID_EVENTS.has(event.eventType);
  const status = paid ? "active" : STATUS_EVENTS.get(event.eventType);
  const receipt = event.eventType === "subscription.payment_succeeded" || event.eventType === "refund.succeeded";
  if (!status && !receipt) return "ignored";

  const { data } = event;
  const orderId = data.orderId;
  const identity = data.merchantProvidedBuyerIdentity;
  const externalId = data.orderMerchantExternalId;
  if (data.productMetadata?.scaninstaPurpose !== MONITOR_BILLING_PURPOSE
    || data.orderMetadata?.billingPurpose !== MONITOR_BILLING_PURPOSE || !orderId
    || !identity?.startsWith(CHECKOUT_PREFIX) || !externalId?.startsWith(CHECKOUT_PREFIX)) return "ignored";
  const applicationId = identity.slice(CHECKOUT_PREFIX.length);
  const checkoutId = externalId.slice(CHECKOUT_PREFIX.length);
  if (!UUID.test(applicationId) || !UUID.test(checkoutId)) return "ignored";

  const eventAt = Date.parse(event.timestamp ?? "");
  const start = Date.parse(data.currentPeriodStart ?? "");
  const end = Date.parse(data.currentPeriodEnd ?? "");
  if (!Number.isFinite(eventAt) || (paid && (data.billingPeriod !== "monthly" || data.currency !== "USD"
    || !Number.isFinite(start) || !Number.isFinite(end) || end <= start || end - start > 32 * 86_400_000))) {
    throw new Error("Invalid monitor subscription period");
  }

  if (receipt) {
    const payment = event.eventType === "subscription.payment_succeeded";
    const reference = payment ? (data.paymentId ?? event.eventId) : event.eventId;
    const amount = payment ? data.chargedAmount : data.refundedAmount;
    if (!reference || data.currency !== "USD" || (payment ? data.paymentStatus !== "succeeded" : data.refundStatus !== "succeeded")) {
      return "ignored";
    }
    const reportedAmount = typeof amount === "string" && /^\d{1,10}(?:\.\d{1,2})?$/.test(amount) ? amount : null;
    if (!payment) await pauseRefundedMonitor(db, checkoutId, orderId);
    await db.query(
      `insert into public.profile_monitor_billing_receipts(event_type, payment_reference, checkout_id, amount_usd, occurred_at)
       select $4, $5, o.checkout_id, $6::numeric, $7::timestamptz
       from public.profile_monitor_orders o where o.checkout_id = $1::uuid and o.application_id = $2::uuid
         and (o.waffo_order_id is null or o.waffo_order_id = $3)
       on conflict do nothing`,
      [checkoutId, applicationId, orderId, event.eventType, reference, reportedAmount, new Date(eventAt).toISOString()],
    );
    return "recorded";
  }

  // Preserve paid-through dates while processing canceling and late/out-of-order deliveries.
  const changed = await db.query(
    `update public.profile_monitor_orders o
     set waffo_order_id = $3,
         provider_status = case when o.provider_updated_at is null or o.provider_updated_at < $5::timestamptz
           or (o.provider_updated_at = $5::timestamptz and $4 = 'canceled') then $4 else o.provider_status end,
         provider_updated_at = greatest(o.provider_updated_at, $5::timestamptz),
         paid_until = greatest(o.paid_until, $6::timestamptz),
         first_paid_at = case when $6::timestamptz is not null then least(o.first_paid_at, $5::timestamptz)
           else o.first_paid_at end
     where o.checkout_id = $1::uuid and o.application_id = $2::uuid
       and (o.waffo_order_id is null or o.waffo_order_id = $3)
     returning checkout_id`,
    [checkoutId, applicationId, orderId, status, new Date(eventAt).toISOString(), paid ? new Date(end).toISOString() : null],
  );
  return changed.length ? "recorded" : "ignored";
}

async function pauseRefundedMonitor(db: DatabaseClient, checkoutId: string, orderId: string) {
  const [order] = await db.query<{ paid_until: string }>(
    `select paid_until::text from public.profile_monitor_orders
     where checkout_id = $1::uuid and waffo_order_id = $2 and paid_until > statement_timestamp()`,
    [checkoutId, orderId],
  );
  if (!order) return;
  const client = createWaffoClient();
  const storeId = process.env.WAFFO_STORE_ID;
  if (!client || !storeId) throw new Error("Monitor refund reconciliation unavailable");

  const result = await client.graphql.query<{ payments: Array<{ status: string; refundStatus: string }> }>({
    query: `query($store: String!, $order: String!) {
      payments(storeId: $store, filter: {orderId: {eq: $order}}, orderBy: created_at_desc, limit: 5) {
        status refundStatus
      }
    }`,
    variables: { store: storeId, order: orderId },
  });
  if (result.errors?.length || !result.data?.payments) throw new Error("Monitor refund lookup failed");
  const latest = result.data.payments.find((item) => ["succeeded", "refunded", "partially_refunded"].includes(item.status));
  if (latest?.refundStatus !== "refunded" && latest?.status !== "refunded") return;
  // A refund for an old period must not expire a concurrently renewed period.
  await db.query(
    `update public.profile_monitor_orders set refunded_until = $3::timestamptz
     where checkout_id = $1::uuid and waffo_order_id = $2 and paid_until = $3::timestamptz`,
    [checkoutId, orderId, order.paid_until],
  );
}
