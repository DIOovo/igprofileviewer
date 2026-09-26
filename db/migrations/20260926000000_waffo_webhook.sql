-- ScanInsta Phase B: Waffo webhook idempotency + entitlement write path.
-- Additive only; does not read or modify the provider-managed auth schema.
-- Apply with DATABASE_DIRECT_URL through the migration runner; never via the pooled URL.

-- Idempotency ledger for inbound Waffo webhook deliveries. The unique key makes
-- the first insert the "claim": a redelivered event hits `on conflict do nothing`
-- and returns no row, so the handler skips fulfillment instead of double-granting.
create table public.billing_webhook_events (
  id bigint generated always as identity primary key,
  provider text not null check (provider = 'waffo'),
  external_event_id text not null,
  event_type text not null,
  external_order_id text,
  external_subscription_id text,
  status text not null default 'received' check (status in ('received', 'processed', 'failed')),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, external_event_id)
);

-- Upsert the single active entitlement row for an account. One row per account
-- (account_id is the PK); a re-activation or plan change overwrites in place,
-- and the external subscription ref stays keyed to the originating Waffo order.
create or replace function public.upsert_account_entitlement(
  p_account_id uuid,
  p_plan text,
  p_status text,
  p_period_start timestamptz,
  p_period_end timestamptz,
  p_external_subscription_ref text
) returns void
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if p_period_end <= p_period_start then
    raise exception 'INVALID_ENTITLEMENT_PERIOD';
  end if;
  insert into public.account_entitlements (
    account_id, plan, status, billing_period_start, billing_period_end, external_subscription_ref
  ) values (
    p_account_id, p_plan, p_status, p_period_start, p_period_end, p_external_subscription_ref
  )
  on conflict (account_id) do update set
    plan = excluded.plan,
    status = excluded.status,
    billing_period_start = excluded.billing_period_start,
    billing_period_end = excluded.billing_period_end,
    external_subscription_ref = excluded.external_subscription_ref,
    updated_at = now();
end;
$$;

-- Transition an existing entitlement's status (canceled / past_due). Never
-- deletes historical credit grants, and only touches the row for the matching
-- account + subscription, so a stray event cannot clobber another subscription.
create or replace function public.update_entitlement_status(
  p_account_id uuid,
  p_external_subscription_ref text,
  p_status text
) returns void
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  update public.account_entitlements
     set status = p_status, updated_at = now()
   where account_id = p_account_id
     and external_subscription_ref = p_external_subscription_ref;
end;
$$;

revoke all on public.billing_webhook_events from public;
revoke all on function public.upsert_account_entitlement(uuid,text,text,timestamptz,timestamptz,text) from public;
revoke all on function public.update_entitlement_status(uuid,text,text) from public;