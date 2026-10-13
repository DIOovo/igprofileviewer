import "server-only";

import type { DatabaseClient } from "@/lib/db";
import type { WaffoWebhookEvent, FulfillmentResult } from "./webhook";

/**
 * Record a test-only Waffo webhook event into the isolated waffo_test_orders
 * table. Requires cross-reference: the event's metadata.intentId must match a
 * pending test order created by the test checkout API. Never calls
 * process_waffo_webhook_event and never grants entitlements.
 *
 * Security chain:
 *   1. Raw Waffo signature verified (route level).
 *   2. Store ID matches production store (route level).
 *   3. metadata.test === "true" flags this as a test event.
 *   4. metadata.intentId must match a pending row in waffo_test_orders.
 *   5. Only then the row is updated; status is idempotent on retry.
 */
export async function processTestWebhookEvent(
  db: DatabaseClient,
  event: WaffoWebhookEvent,
): Promise<FulfillmentResult> {
  const metadata = event.data?.orderMetadata ?? {};
  const intentId = metadata.intentId;

  if (!intentId || typeof intentId !== "string") {
    return { outcome: "ignored", detail: "test_missing_intent_id" };
  }

  const [row] = await db.query<{ id: number; status: string }>(
    `update public.waffo_test_orders
     set waffo_order_id = $2,
         webhook_event_id = $3,
         webhook_event_type = $4,
         status = 'processed',
         processed_at = now()
     where intent_id = $1::uuid
       and status = 'pending'
     returning id, status`,
    [
      intentId,
      event.data?.orderId ?? null,
      event.id,
      event.eventType,
    ],
  );

  if (!row) {
    // Check if already processed (idempotent retry)
    const [existing] = await db.query<{ id: number; status: string }>(
      `select id, status from public.waffo_test_orders where intent_id = $1::uuid`,
      [intentId],
    );
    if (existing?.status === "processed") {
      return { outcome: "ignored", detail: "test_duplicate" };
    }
    return { outcome: "ignored", detail: "test_no_matching_order" };
  }

  return { outcome: "ignored", detail: "test_order_recorded" };
}
