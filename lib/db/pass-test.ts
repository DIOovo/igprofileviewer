import "server-only";

import type { DatabaseClient } from "@/lib/db";

export interface PassTestOrder {
  intentId: string;
  productId: string | null;
  currency: string;
  amount: string;
  checkoutCreated: boolean;
  status: "pending" | "processed";
  waffoOrderId: string | null;
  createdAt: Date;
  processedAt: Date | null;
}

export async function checkPassTestDatabase(db: DatabaseClient) {
  const [capabilities, columns] = await Promise.all([
    db.query<{
      balance_function: string | null;
      atomic_function: string | null;
      grants_table: string | null;
      test_orders_table: string | null;
      can_execute_balance: boolean | null;
      can_execute_atomic: boolean | null;
    }>(`select
      to_regprocedure('public.one_time_pass_balance(uuid)')::text as balance_function,
      to_regprocedure('public.process_waffo_webhook_event(text,text,text,text,text,text,text,text,timestamp with time zone,timestamp with time zone,text,text,text)')::text as atomic_function,
      to_regclass('public.one_time_pass_grants')::text as grants_table,
      to_regclass('public.waffo_test_orders')::text as test_orders_table,
      case when to_regprocedure('public.one_time_pass_balance(uuid)') is null then false
        else has_function_privilege(current_user, to_regprocedure('public.one_time_pass_balance(uuid)'), 'EXECUTE') end as can_execute_balance,
      case when to_regprocedure('public.process_waffo_webhook_event(text,text,text,text,text,text,text,text,timestamp with time zone,timestamp with time zone,text,text,text)') is null then false
        else has_function_privilege(current_user, to_regprocedure('public.process_waffo_webhook_event(text,text,text,text,text,text,text,text,timestamp with time zone,timestamp with time zone,text,text,text)'), 'EXECUTE') end as can_execute_atomic`),
    db.query<{ column_name: string }>(`select column_name
      from information_schema.columns
     where table_schema = 'public' and table_name = 'waffo_test_orders'
       and column_name in ('product_id', 'checkout_session_id')`),
  ]);
  const row = capabilities[0];
  const columnNames = new Set(columns.map((column) => column.column_name));
  return Boolean(
    row?.balance_function
    && row.atomic_function
    && row.grants_table
    && row.test_orders_table
    && row.can_execute_balance
    && row.can_execute_atomic
    && columnNames.has("product_id")
    && columnNames.has("checkout_session_id"),
  );
}

export async function createPassTestIntent(db: DatabaseClient, input: {
  intentId: string;
  externalId: string;
  buyerIdentity: string;
  buyerEmail: string | null;
  productId: string;
  amount: string;
  currency: string;
}) {
  const [row] = await db.query<{ intent_id: string }>(`insert into public.waffo_test_orders (
      intent_id, order_merchant_external_id, buyer_identity, buyer_email,
      product_id, amount, currency, status
    ) values ($1::uuid, $2, $3, $4, $5, $6, $7, 'pending')
    on conflict (intent_id) do update set intent_id = excluded.intent_id
    returning intent_id`, [
    input.intentId, input.externalId, input.buyerIdentity, input.buyerEmail,
    input.productId, input.amount, input.currency,
  ]);
  if (!row?.intent_id) throw new Error("PASS_TEST_INTENT_CREATE_FAILED");

  const [trusted] = await db.query<{
    order_merchant_external_id: string;
    buyer_identity: string;
    product_id: string | null;
    amount: string;
    currency: string;
  }>(`select order_merchant_external_id, buyer_identity, product_id, amount, currency
       from public.waffo_test_orders where intent_id = $1::uuid`, [input.intentId]);
  if (
    !trusted
    || trusted.order_merchant_external_id !== input.externalId
    || trusted.buyer_identity !== input.buyerIdentity
    || trusted.product_id !== input.productId
    || trusted.amount !== input.amount
    || trusted.currency !== input.currency
  ) throw new Error("PASS_TEST_INTENT_MISMATCH");
}

export async function markPassTestCheckoutCreated(
  db: DatabaseClient,
  intentId: string,
  sessionId: string,
) {
  await db.query(`update public.waffo_test_orders
     set checkout_session_id = $2
   where intent_id = $1::uuid and status = 'pending'`, [intentId, sessionId]);
}

export async function getLatestPassTestOrder(
  db: DatabaseClient,
  buyerIdentity: string,
): Promise<PassTestOrder | null> {
  const [row] = await db.query<{
    intent_id: string;
    product_id: string | null;
    currency: string;
    amount: string;
    checkout_session_id: string | null;
    status: "pending" | "processed";
    waffo_order_id: string | null;
    created_at: string | Date;
    processed_at: string | Date | null;
  }>(`select intent_id, product_id, currency, amount, checkout_session_id,
            status, waffo_order_id, created_at, processed_at
       from public.waffo_test_orders
      where buyer_identity = $1
      order by created_at desc, id desc limit 1`, [buyerIdentity]);
  return row ? {
    intentId: row.intent_id,
    productId: row.product_id,
    currency: row.currency,
    amount: row.amount,
    checkoutCreated: Boolean(row.checkout_session_id),
    status: row.status,
    waffoOrderId: row.waffo_order_id,
    createdAt: new Date(row.created_at),
    processedAt: row.processed_at ? new Date(row.processed_at) : null,
  } : null;
}

export async function findTrustedPassTestOrder(db: DatabaseClient, input: {
  intentId: string;
  externalId: string;
  buyerIdentity: string;
  productId: string;
  amount: string;
  currency: string;
}) {
  const [row] = await db.query<{ id: number }>(`select id
      from public.waffo_test_orders
     where intent_id = $1::uuid
       and order_merchant_external_id = $2
       and buyer_identity = $3
       and product_id = $4
       and amount = $5
       and currency = $6
       and checkout_session_id is not null`, [
    input.intentId, input.externalId, input.buyerIdentity,
    input.productId, input.amount, input.currency,
  ]);
  return row?.id ?? null;
}

export async function markPassTestWebhookProcessed(db: DatabaseClient, input: {
  rowId: number;
  orderId: string;
  eventId: string;
  eventType: string;
}) {
  await db.query(`update public.waffo_test_orders
     set waffo_order_id = $2,
         webhook_event_id = $3,
         webhook_event_type = $4,
         status = 'processed',
         processed_at = coalesce(processed_at, now())
   where id = $1`, [input.rowId, input.orderId, input.eventId, input.eventType]);
}
