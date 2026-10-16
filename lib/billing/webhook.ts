import "server-only";

import type { DatabaseClient } from "@/lib/db";
import {
  getPassTestProductId,
  PASS_TEST_PURPOSE,
} from "./pass-test";
import {
  findTrustedPassTestOrder,
  markPassTestWebhookProcessed,
} from "@/lib/db/pass-test";
import { getBillingProduct, isBillingSku } from "./products";
import { slotKey } from "./subscription-slots";

/**
 * Waffo webhook fulfillment. Runs after signature verification (see the route in
 * app/api/billing/webhook/waffo). Maps the event to an entitlement / credit grant
 * against the server-side SKU config only — never product names, amounts, or
 * emails. `process_waffo_webhook_event` performs the claim, fulfillment, and
 * processed marker in one PostgreSQL transaction. A failure rolls back the
 * claim, while a concurrent or later redelivery observes `processed` and exits.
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

export interface WaffoWebhookEvent {
  id: string;
  eventType: string;
  storeId: string;
  data: {
    orderId?: string;
    orderStatus?: string;
    merchantProvidedBuyerIdentity?: string;
    orderMerchantExternalId?: string;
    currency?: string;
    chargedAmount?: string;
    amount?: string;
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

type AtomicAction = "credit_pack" | "one_time_pass" | "subscription" | "status" | "ignored";

interface AtomicEventParams {
  action: AtomicAction;
  plan?: "plus" | "pro" | "team";
  billingInterval?: "monthly" | "yearly";
  grantReference?: string;
  packSource?: "pack_1000" | "pack_2500";
  entitlementStatus?: "canceled" | "paused";
}

async function processAtomically(
  db: DatabaseClient,
  event: WaffoWebhookEvent,
  params: AtomicEventParams,
): Promise<FulfillmentResult> {
  const rows = await db.query<{ outcome: "fulfilled" | "duplicate" | "ignored" }>(
    `select public.process_waffo_webhook_event(
       $1, $2, $3, $4, $5, $6, $7, $8,
       $9::timestamptz, $10::timestamptz, $11, $12, $13
     ) as outcome`,
    [
      event.id,
      event.eventType,
      event.data.orderId ?? null,
      event.data.merchantProvidedBuyerIdentity ?? null,
      event.data.orderMetadata?.sku ?? null,
      params.action,
      params.plan ?? null,
      params.billingInterval ?? null,
      event.data.currentPeriodStart ?? null,
      event.data.currentPeriodEnd ?? null,
      params.grantReference ?? null,
      params.packSource ?? null,
      params.entitlementStatus ?? null,
    ],
  );
  const outcome = rows[0]?.outcome;
  if (!outcome) throw new Error("Atomic Waffo processor returned no outcome");
  return { outcome };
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
  const { eventType, data } = event;
  const orderId = data.orderId ?? "";

  switch (eventType) {
    case ORDER_COMPLETED: {
      const sku = data.orderMetadata?.sku;
      if (data.orderMetadata?.billingPurpose === PASS_TEST_PURPOSE) {
        const productId = getPassTestProductId();
        const intentId = data.orderMetadata.testIntentId;
        const identity = data.merchantProvidedBuyerIdentity;
        const externalId = data.orderMerchantExternalId;
        const currency = data.currency?.trim().toUpperCase();
        const rawAmount = data.chargedAmount ?? data.amount;
        const numericAmount = rawAmount && /^\d+(?:\.\d{1,2})?$/.test(rawAmount)
          ? Number(rawAmount)
          : Number.NaN;
        const amount = Number.isFinite(numericAmount) ? numericAmount.toFixed(2) : null;
        if (
          sku !== "pass_1"
          || !productId
          || !intentId
          || !identity
          || !externalId
          || !currency
          || !amount
          || (data.orderStatus && data.orderStatus !== "completed")
        ) throw new Error("WAFFO_PASS_TEST_EVENT_INVALID");

        const testOrderId = await findTrustedPassTestOrder(db, {
          intentId,
          externalId,
          buyerIdentity: identity,
          productId,
          amount,
          currency,
        });
        if (!testOrderId) throw new Error("WAFFO_PASS_TEST_ORDER_NOT_TRUSTED");

        const result = await processAtomically(db, event, { action: "one_time_pass" });
        await markPassTestWebhookProcessed(db, {
          rowId: testOrderId,
          orderId,
          eventId: event.id,
          eventType,
        });
        return result;
      }
      if (sku === "pass_1") {
        return processAtomically(db, event, { action: "one_time_pass" });
      }
      if (sku !== "credits_1000" && sku !== "credits_2500") {
        return isBillingSku(sku)
          ? processAtomically(db, event, { action: "ignored" })
          : { outcome: "unknown_sku", detail: sku };
      }
      return processAtomically(db, event, {
        action: "credit_pack",
        packSource: PACK_SOURCE[sku],
      });
    }

    case SUBSCRIPTION_ACTIVATED:
    case SUBSCRIPTION_RENEWED: {
      const sku = data.orderMetadata?.sku;
      if (!isBillingSku(sku)) return { outcome: "unknown_sku", detail: sku };
      const product = getBillingProduct(sku);
      if (product.kind !== "subscription" || !product.plan || !product.billingInterval) {
        return processAtomically(db, event, { action: "ignored" });
      }
      const periodStart = data.currentPeriodStart;
      if (!periodStart) throw new Error("Subscription event missing billing period");
      const grantReference = product.billingInterval === "yearly"
        ? `${orderId}:${slotKey(new Date(periodStart))}`
        : `${orderId}:${periodStart}`;
      return processAtomically(db, event, {
        action: "subscription",
        plan: product.plan,
        billingInterval: product.billingInterval,
        grantReference,
      });
    }

    case SUBSCRIPTION_CANCELED:
      return processAtomically(db, event, {
        action: "status",
        entitlementStatus: "canceled",
      });

    case SUBSCRIPTION_PAST_DUE:
      return processAtomically(db, event, {
        action: "status",
        entitlementStatus: "paused",
      });

    case SUBSCRIPTION_PAYMENT_SUCCEEDED:
    default:
      // Pure receipt (payment_succeeded), refunds, and unhandled subscription
      // events: acknowledge without granting (no double-grant against activated/renewed).
      return processAtomically(db, event, { action: "ignored" });
  }
}
