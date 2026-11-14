import "server-only";
import { createDodoClient } from "@/lib/billing/dodo";
import { processDodoWebhook } from "@/lib/billing/dodo-webhook";
import { createDatabaseFromEnv } from "@/lib/db";

export async function POST(request: Request) {
  const businessId = process.env.DODO_PAYMENTS_BUSINESS_ID?.trim();
  if (!businessId || !process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim()) {
    return new Response("Webhook not configured", { status: 503 });
  }
  let client;
  try { client = createDodoClient(); } catch {
    return new Response("Webhook not configured", { status: 503 });
  }
  const rawBody = await request.text();
  const eventId = request.headers.get("webhook-id");
  let event;
  try {
    if (!eventId) throw new Error("MISSING_SIGNATURE");
    event = client.webhooks.unwrap(rawBody, { headers: {
      "webhook-id": eventId,
      "webhook-signature": request.headers.get("webhook-signature") ?? "",
      "webhook-timestamp": request.headers.get("webhook-timestamp") ?? "",
    } });
  } catch { return new Response("Invalid signature", { status: 401 }); }
  if (event.business_id !== businessId) return new Response("Invalid business", { status: 401 });
  const db = createDatabaseFromEnv();
  if (!db) return new Response("Database not configured", { status: 503 });
  try {
    await processDodoWebhook(db, client, eventId!, event);
    return new Response("OK", { status: 200 });
  } catch (cause) {
    const error = cause as { message?: unknown; code?: unknown; status?: unknown } | null;
    const code = typeof error?.message === "string" && /^DODO_[A-Z0-9_]+$/.test(error.message)
      ? error.message
      : typeof error?.code === "string" && /^[A-Z0-9]{5}$/.test(error.code) ? error.code : "UNEXPECTED_PROCESSING_ERROR";
    console.error("[billing:dodo] webhook processing failed", {
      eventType: event.type, errorCode: code,
      ...(typeof error?.status === "number" ? { upstreamStatus: error.status } : {}),
    });
    return new Response("Processing failed", { status: 500 });
  }
}
