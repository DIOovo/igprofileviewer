import "server-only";

import { verifyWebhook } from "@waffo/pancake-ts";
import { createDatabaseFromEnv } from "@/lib/db";
import { processWaffoWebhookEvent, type WaffoWebhookEvent } from "@/lib/billing/webhook";
import { recordWaffoPurchaseConversion } from "@/lib/billing/purchase-conversion";
import { reportWaffoPayment } from "@/lib/billing/pvuv";
import { isMonitorWebhook, processMonitorWebhook } from "@/lib/profile/monitor-billing";

export async function POST(request: Request) {
  // Signature is computed over the raw body, so read it unparsed and verify
  // before any JSON.parse.
  const rawBody = await request.text();
  const signature = request.headers.get("x-waffo-signature");

  if (!signature) {
    return new Response("Missing signature", { status: 401 });
  }

  let event: WaffoWebhookEvent;
  try {
    event = verifyWebhook(rawBody, signature) as unknown as WaffoWebhookEvent;
  } catch {
    return new Response("Invalid signature", { status: 401 });
  }

  const expectedStoreId = process.env.WAFFO_STORE_ID?.trim();
  if (!expectedStoreId) {
    return new Response("Webhook store not configured", { status: 500 });
  }
  if (event.storeId !== expectedStoreId) {
    return new Response("Invalid store", { status: 401 });
  }

  const db = createDatabaseFromEnv();
  if (!db) {
    return new Response("Webhook database not configured", { status: 500 });
  }

  let result;
  try {
    if (isMonitorWebhook(event)) {
      const outcome = await processMonitorWebhook(db, event);
      console.info("[billing:webhook:monitor]", { eventType: event.eventType, eventId: event.id, outcome });
      return new Response("OK", { status: 200 });
    }
    result = await processWaffoWebhookEvent(db, event);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    // Log structured fields only — never the raw payload, signature, or secrets.
    console.error("[billing:webhook] processing failed", {
      eventType: event?.eventType,
      eventId: event?.id,
      error: message,
    });
    return new Response("Processing failed", { status: 500 });
  }

  if (result.outcome === "missing_identity" || result.outcome === "unknown_sku") {
    return new Response("Processing failed", { status: 500 });
  }

  await recordWaffoPurchaseConversion(db, event);
  if (["fulfilled", "duplicate", "ignored"].includes(result.outcome)) {
    await reportWaffoPayment(db, event);
  }

  console.info("[billing:webhook]", {
    eventType: event.eventType,
    eventId: event.id,
    sku: event.data?.orderMetadata?.sku,
    outcome: result.outcome,
    detail: result.detail,
  });

  return new Response("OK", { status: 200 });
}
