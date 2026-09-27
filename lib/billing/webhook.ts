import "server-only";

import type { DatabaseClient } from "@/lib/db";
import { getBillingProduct, isBillingSku } from "./products";
import { slotKey } from "./subscription-slots";

/**
 * Waffo webhook fulfillment. Runs after signature verification (see the route in
 * app/api/billing/webhook/waffo). Maps the event to an entitlement / credit grant
 * against the server-side SKU config only — never product names, amounts, or
 * emails. Every write is idempotent:
 *
 * - the delivery is claimed once via `billing_webhook_events`' unique key;
 * - entitlement upsert is keyed on `account_id`;
 * - grants are keyed on `(account_id, source, external_reference)`.
 */

export const ORDER_COMPLETED = "order.completed";
export const SUBSCRIPTION_ACTIVATED = "subscription.activated";
export const SUBSCRIPTION_RENEWED = "subscription.renewed";
export const SUBSCRIPTION_PAYMENT_SUCCEEDED = "subscription.payment_succeeded";
export const SUBSCRIPTION_CANCELED = "subscription.canceled";
export const SUBSCRIPTION_PAST_DUE = "subscription.past_due";

const PACK_SOURCE = {
  credits_1000: "pack_1000",
  credits_2500: "pack_2500",
} as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface WaffoWebhookEvent {
  id: string;
  eventType: string;
  storeId: string;
  data: {
    orderId?: string;
    merchantProvidedBuyerIdentity?: string;
    orderMetadata?: Record<string, string>;
    currentPeriodStart?: string;
    currentPeriodEnd?: string;
  };
}

export type FulfillmentOutcome =
  | "fulfilled"
  | "duplicate"
  | "missing_identity"
  | "unknown_sku"
  | "ignored";

export interface FulfillmentResult {
  outcome: FulfillmentOutcome;
  detail?: string;
}

function isSubscriptionEvent(eventType: string): boolean {
  return eventType.startsWith("subscription.");
}

/** Resolve the stable internal account from the merchant-provided buyer identity (app_users.id). */
async function resolveAccount(
  db: DatabaseClient,
  identity: string | undefined,
): Promise<string | null> {
  if (!identity || !UUID_RE.test(identity)) return null;
  const rows = await db.query<{ id: string }>(
    "select id from public.app_users where id = $1::uuid",
    [identity],
  );
  return rows[0]?.id ?? null;
}

async function grantCreditPack(
  db: DatabaseClient,
  accountId: string,
  sku: "credits_1000" | "credits_2500",
  orderId: string,
): Promise<void> {
  await db.query("select public.create_credit_pack_grant($1::uuid, $2, now(), $3)", [
    accountId,
    PACK_SOURCE[sku],
    orderId,
  ]);
}

async function grantSubscriptionCycle(
  db: DatabaseClient,
  accountId: string,
  plan: "plus" | "pro" | "team",
  interval: "monthly" | "yearly",
  data: WaffoWebhookEvent["data"],
  orderId: string,
): Promise<void> {
  const periodStart = data.currentPeriodStart;
  const periodEnd = data.currentPeriodEnd;
  if (!periodStart || !periodEnd) throw new Error("Subscription event missing billing period");

  // Entitlement covers the full subscription period (monthly = one month, yearly = one year).
  await db.query(
    "select public.upsert_account_entitlement($1::uuid, $2, 'active', $3::timestamptz, $4::timestamptz, $5)",
    [accountId, plan, periodStart, periodEnd, orderId],
  );

  // Monthly grant covers one calendar month. Yearly plans still grant monthly
  // allowances, so issue a single one-month slice here; months 2..N are the
  // responsibility of the yearly grant scheduler, not this webhook.
  if (interval === "yearly") {
    // Slice 0 key uses the canonical UTC date of the annual start so the scheduler
    // produces the identical reference and dedupes instead of double-granting.
    const externalRef = `${orderId}:${slotKey(new Date(periodStart))}`;
    await db.query(
      "select public.create_monthly_credit_grant($1::uuid, $2, $3::timestamptz, $3::timestamptz + interval '1 month', $4)",
      [accountId, plan, periodStart, externalRef],
    );
  } else {
    const externalRef = `${orderId}:${periodStart}`;
    await db.query(
      "select public.create_monthly_credit_grant($1::uuid, $2, $3::timestamptz, $4::timestamptz, $5)",
      [accountId, plan, periodStart, periodEnd, externalRef],
    );
  }
}

async function setEntitlementStatus(
  db: DatabaseClient,
  accountId: string,
  orderId: string,
  status: "canceled" | "paused",
): Promise<void> {
  await db.query("select public.update_entitlement_status($1::uuid, $2, $3)", [
    accountId,
    orderId,
    status,
  ]);
}

/**
 * Process one verified Waffo event. Throws only on unexpected database failures;
 * business skips (unknown product, missing identity, unhandled event) return a
 * result without mutating entitlements or credits.
 */
export async function processWaffoWebhookEvent(
  db: DatabaseClient,
  event: WaffoWebhookEvent,
): Promise<FulfillmentResult> {
  const { id: deliveryId, eventType, data } = event;
  const orderId = data.orderId ?? null;

  // 1. Claim the delivery. A redelivery returns no row and is a no-op.
  const claimed = await db.query<{ id: number }>(
    `insert into public.billing_webhook_events
       (provider, external_event_id, event_type, external_order_id, external_subscription_id)
     values ('waffo', $1, $2, $3, $4)
     on conflict (provider, external_event_id) do nothing
     returning id`,
    [deliveryId, eventType, orderId, isSubscriptionEvent(eventType) ? orderId : null],
  );
  if (!claimed[0]) return { outcome: "duplicate" };

  // 2. Resolve the account. Never falls back to email.
  const accountId = await resolveAccount(db, data.merchantProvidedBuyerIdentity);
  if (!accountId) return { outcome: "missing_identity" };

  // 3. Fulfill by event type.
  switch (eventType) {
    case ORDER_COMPLETED: {
      const sku = data.orderMetadata?.sku;
      if (sku !== "credits_1000" && sku !== "credits_2500") {
        return { outcome: isBillingSku(sku) ? "ignored" : "unknown_sku", detail: sku };
      }
      await grantCreditPack(db, accountId, sku, orderId ?? "");
      return { outcome: "fulfilled", detail: "credit pack granted" };
    }

    case SUBSCRIPTION_ACTIVATED:
    case SUBSCRIPTION_RENEWED: {
      const sku = data.orderMetadata?.sku;
      if (!isBillingSku(sku)) return { outcome: "unknown_sku", detail: sku };
      const product = getBillingProduct(sku);
      if (product.kind !== "subscription" || !product.plan || !product.billingInterval) {
        return { outcome: "ignored", detail: sku };
      }
      await grantSubscriptionCycle(
        db,
        accountId,
        product.plan,
        product.billingInterval,
        data,
        orderId ?? "",
      );
      return { outcome: "fulfilled", detail: "subscription entitlement + monthly grant" };
    }

    case SUBSCRIPTION_CANCELED:
      await setEntitlementStatus(db, accountId, orderId ?? "", "canceled");
      return { outcome: "fulfilled", detail: "entitlement canceled" };

    case SUBSCRIPTION_PAST_DUE:
      await setEntitlementStatus(db, accountId, orderId ?? "", "paused");
      return { outcome: "fulfilled", detail: "entitlement paused" };

    case SUBSCRIPTION_PAYMENT_SUCCEEDED:
    default:
      // Pure receipt (payment_succeeded), refunds, and unhandled subscription
      // events: acknowledge without granting (no double-grant against activated/renewed).
      return { outcome: "ignored", detail: eventType };
  }
}