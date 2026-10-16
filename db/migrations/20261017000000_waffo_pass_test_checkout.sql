-- Temporary, access-controlled One-Time Pass checkout audit records.
-- This stores no payment credentials and does not replace the normal Pass grant.
-- Apply only after 20261016000000_one_time_pass.sql has been reviewed/applied.

create table if not exists public.waffo_test_orders (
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

alter table public.waffo_test_orders
  add column if not exists product_id text,
  add column if not exists checkout_session_id text;

create index if not exists waffo_test_orders_buyer_created_idx
  on public.waffo_test_orders (buyer_identity, created_at desc, id desc);

revoke all on public.waffo_test_orders from public;
