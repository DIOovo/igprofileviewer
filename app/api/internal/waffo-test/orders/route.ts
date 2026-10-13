import "server-only";

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { isAdmin } from "@/lib/auth/admin";
import { createDatabaseFromEnv } from "@/lib/db";

function error(code: string, status: number) {
  return NextResponse.json({ error: { code } }, { status });
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return error("AUTH_REQUIRED", 401);
  if (!isAdmin(user.email)) return error("FORBIDDEN", 403);

  const db = createDatabaseFromEnv();
  if (!db) return error("DATABASE_ERROR", 500);

  const rows = await db.query<{
    id: number;
    intent_id: string;
    order_merchant_external_id: string;
    buyer_identity: string;
    buyer_email: string | null;
    amount: string;
    currency: string;
    waffo_order_id: string | null;
    webhook_event_id: string | null;
    webhook_event_type: string | null;
    status: string;
    created_at: string | Date;
    processed_at: string | Date | null;
  }>(
    `select id, intent_id, order_merchant_external_id, buyer_identity, buyer_email,
            amount, currency, waffo_order_id, webhook_event_id, webhook_event_type,
            status, created_at, processed_at
       from public.waffo_test_orders
      order by created_at desc
      limit 50`,
  );

  const orders = rows.map((r) => ({
    id: r.id,
    intentId: r.intent_id,
    orderMerchantExternalId: r.order_merchant_external_id,
    buyerIdentity: r.buyer_identity,
    buyerEmail: r.buyer_email,
    amount: r.amount,
    currency: r.currency,
    waffoOrderId: r.waffo_order_id,
    webhookEventId: r.webhook_event_id,
    webhookEventType: r.webhook_event_type,
    status: r.status,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
    processedAt: r.processed_at instanceof Date
      ? r.processed_at.toISOString()
      : r.processed_at ?? null,
  }));

  return NextResponse.json({ orders });
}
