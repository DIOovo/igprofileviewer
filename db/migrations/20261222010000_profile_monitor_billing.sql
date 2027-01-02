begin;

create table public.profile_monitor_orders (
  checkout_id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.profile_monitor_waitlist(confirmation_id),
  product_id text not null,
  created_at timestamptz not null default now(),
  waffo_order_id text unique,
  provider_status text not null default 'checkout'
    check (provider_status in ('checkout', 'active', 'canceling', 'canceled', 'past_due')),
  provider_updated_at timestamptz,
  paid_until timestamptz,
  refunded_until timestamptz,
  first_paid_at timestamptz
);

create table public.profile_monitor_billing_receipts (
  event_type text not null,
  payment_reference text not null,
  checkout_id uuid not null references public.profile_monitor_orders(checkout_id),
  amount_usd numeric(12, 2),
  occurred_at timestamptz not null,
  primary key (event_type, payment_reference)
);

alter table public.profile_monitor_billing_receipts enable row level security;
revoke all on public.profile_monitor_billing_receipts from public;

create index profile_monitor_orders_application on public.profile_monitor_orders (application_id, created_at desc);
alter table public.profile_monitor_orders enable row level security;
revoke all on public.profile_monitor_orders from public;

create function public.reserve_profile_monitor_checkout(p_email text, p_product text)
returns table (application_id uuid, checkout_id uuid, state text)
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  application uuid;
  attempt public.profile_monitor_orders%rowtype;
begin
  -- Across tabs and Workers, lock the customer's monitor before reserving a checkout.
  select w.confirmation_id into application
  from public.profile_monitor_waitlist w
  where w.email = p_email and w.monitor_trial_ends_at <= statement_timestamp()
    and w.monitor_stopped_at is null and w.monitor_username is not null
  for update;
  if application is null then return; end if;

  select o.* into attempt from public.profile_monitor_orders o
  where o.application_id = application
    and (o.provider_status in ('active', 'canceling', 'past_due')
      or (o.provider_status = 'checkout' and o.created_at > statement_timestamp() - interval '45 minutes'))
  order by (o.provider_status <> 'checkout') desc, o.created_at desc
  limit 1;

  if not found then
    insert into public.profile_monitor_orders(application_id, product_id)
    values (application, p_product)
    returning * into attempt;
  end if;

  return query select application, attempt.checkout_id, case
    when attempt.provider_status <> 'checkout' then 'manage'
    when attempt.created_at <= statement_timestamp() - interval '12 minutes' then 'pending'
    when attempt.product_id <> p_product then 'pending'
    else 'checkout'
  end;
end;
$$;
revoke all on function public.reserve_profile_monitor_checkout(text, text) from public;
commit;
