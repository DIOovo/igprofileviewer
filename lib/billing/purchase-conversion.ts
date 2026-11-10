import "server-only";
import type { DatabaseClient } from "@/lib/db";
import { isBillingSku, type BillingSku } from "./products";
import type { WaffoWebhookEvent } from "./webhook";
import { PASS_TEST_PURPOSE } from "./pass-test";

export const PURCHASE_INTENT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACCOUNT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ConfirmedPurchase {
  provider: "dodo" | "waffo";
  accountId: string;
  intentId: string;
  paymentId: string;
  sku: BillingSku;
  eventId: string;
}

// Called only after verified provider processing commits. The SELECT also
// requires the persisted paid event; a redirect or balance change is not proof.
export async function recordPurchaseConversion(db: DatabaseClient, purchase: ConfirmedPurchase) {
  try {
    await db.query(
      `insert into public.purchase_conversion_receipts(provider,account_id,intent_id,payment_id,sku)
       select $1,$2::uuid,$3::uuid,$4,$5
       where exists(select 1 from public.billing_webhook_events
         where provider=$1 and external_event_id=$6 and external_order_id=$4
         and status='processed' and event_type=case when $1='dodo'
           then 'payment.succeeded' else 'order.completed' end)
       on conflict do nothing`,
      [purchase.provider, purchase.accountId, purchase.intentId, purchase.paymentId, purchase.sku, purchase.eventId],
    );
  } catch {
    // Analytics must never fail fulfillment or cause the payment to be repeated.
    console.error("[billing:analytics] receipt recording unavailable");
  }
}

export async function recordWaffoPurchaseConversion(db: DatabaseClient, event: WaffoWebhookEvent) {
  const { data } = event;
  const amount = data?.chargedAmount ?? data?.amount;
  if (event.eventType !== "order.completed" || !data?.orderId
    || (data.orderStatus && data.orderStatus !== "completed")
    || data.orderMetadata?.billingPurpose === PASS_TEST_PURPOSE
    || typeof amount !== "string" || !/^\d+(?:\.\d+)?$/.test(amount) || Number(amount) <= 0
    || !isBillingSku(data.orderMetadata?.sku)) return;
  const accountId = data.merchantProvidedBuyerIdentity;
  const externalId = data.orderMerchantExternalId?.split(":");
  if (!accountId || !ACCOUNT_RE.test(accountId) || externalId?.length !== 2
    || externalId[0] !== accountId || !PURCHASE_INTENT_RE.test(externalId[1])) return;
  await recordPurchaseConversion(db, {
    provider: "waffo", accountId, intentId: externalId[1],
    paymentId: data.orderId, sku: data.orderMetadata.sku, eventId: event.id,
  });
}

export async function claimPurchaseConversion(
  db: DatabaseClient, provider: "dodo" | "waffo", accountId: string, intentId: string,
): Promise<{ state: "ready"; sku: BillingSku } | { state: "pending" | "already_claimed" }> {
  const [claimed] = await db.query<{ sku: string }>(
    `update public.purchase_conversion_receipts set claimed_at=now()
     where provider=$1 and account_id=$2::uuid and intent_id=$3::uuid and claimed_at is null
     returning sku`, [provider, accountId, intentId],
  );
  if (claimed && isBillingSku(claimed.sku)) return { state: "ready", sku: claimed.sku };
  const [existing] = await db.query<{ exists: boolean }>(
    `select exists(select 1 from public.purchase_conversion_receipts
     where provider=$1 and account_id=$2::uuid and intent_id=$3::uuid) as exists`,
    [provider, accountId, intentId],
  );
  return { state: existing?.exists ? "already_claimed" : "pending" };
}
