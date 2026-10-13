-- Temporary table for Waffo ¥1 test payment verification.
-- Isolated from formal billing_webhook_events; never triggers entitlement grants.
--
-- Lifecycle:
--   1. Test checkout API creates a row with status='pending' and a unique intent_id.
--   2. Webhook arrives with metadata.intentId → matched by intent_id → row updated.
--   3. Status transitions: pending → processed. Once processed, idempotent on retry.
--
-- Drop after test completion: DROP TABLE IF EXISTS public.waffo_test_orders;

create table public.waffo_test_orders (
  id bigint generated always as identity primary key,
  intent_id uuid not null unique,
  order_merchant_external_id text not null,
  buyer_identity text not null,
  buyer_email text,
  amount text not null,
  currency text not null,
  waffo_order_id text,
  webhook_event_id text,
  webhook_event_type text,
  status text not null default 'pending' check (status in ('pending', 'processed')),
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

revoke all on public.waffo_test_orders from public;
