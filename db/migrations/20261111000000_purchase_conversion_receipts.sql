-- Analytics only. No changes to financial RPCs, balances or historical orders.
-- Apply with the existing runtime role's owner; otherwise grant this table to
-- that role explicitly. No grants to PUBLIC / browser-facing roles.
begin;
create table if not exists public.purchase_conversion_receipts (
  provider text not null check (provider in ('dodo', 'waffo')),
  account_id uuid not null references public.app_users(id),
  intent_id uuid not null,
  payment_id text not null,
  sku text not null check (sku in ('plus_monthly','plus_yearly','pro_monthly','pro_yearly',
    'team_monthly','team_yearly','credits_1000','credits_2500','pass_1')),
  confirmed_at timestamptz not null default now(),
  claimed_at timestamptz,
  primary key (provider, account_id, intent_id),
  unique (provider, payment_id)
);
revoke all on public.purchase_conversion_receipts from public;
alter table public.purchase_conversion_receipts enable row level security;
-- As with existing billing tables, the runtime owner is trusted; no public RLS policies.
commit;
