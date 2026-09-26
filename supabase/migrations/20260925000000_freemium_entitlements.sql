-- Phase B1 foundation only. This migration must be reviewed and applied separately.
create extension if not exists pgcrypto;

create table public.account_entitlements (
  account_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null check (plan in ('plus', 'pro', 'team')),
  status text not null check (status in ('active', 'paused', 'canceled', 'expired')),
  billing_period_start timestamptz not null,
  billing_period_end timestamptz not null,
  external_subscription_ref text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (billing_period_end > billing_period_start)
);

create table public.credit_grants (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('monthly', 'pack_1000', 'pack_2500')),
  credits_total integer not null check (credits_total > 0),
  credits_remaining integer not null check (credits_remaining >= 0 and credits_remaining <= credits_total),
  billing_period_start timestamptz,
  billing_period_end timestamptz,
  expires_at timestamptz not null,
  external_reference text not null,
  created_at timestamptz not null default now(),
  unique (account_id, source, external_reference),
  check (
    (source = 'monthly' and billing_period_start is not null and billing_period_end is not null and expires_at = billing_period_end)
    or (source <> 'monthly' and billing_period_start is null and billing_period_end is null)
  )
);

create index credit_grants_consumption_idx
  on public.credit_grants (account_id, expires_at, created_at, id)
  where credits_remaining > 0;

create table public.credit_reservations (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  operation_id uuid not null unique,
  credits integer not null check (credits > 0),
  status text not null default 'reserved' check (status in ('reserved', 'committed', 'released')),
  created_at timestamptz not null default now(),
  finalized_at timestamptz
);

create table public.credit_reservation_allocations (
  reservation_id uuid not null references public.credit_reservations(id) on delete cascade,
  grant_id uuid not null references public.credit_grants(id),
  credits integer not null check (credits > 0),
  primary key (reservation_id, grant_id)
);

create table public.usage_ledger (
  id bigint generated always as identity primary key,
  request_id uuid not null unique,
  account_id uuid references auth.users(id) on delete set null,
  anonymous_identity_hash text,
  username_hash text not null,
  credits integer not null check (credits >= 0),
  operation text not null check (operation in ('profile_lookup')),
  cache_hit boolean not null,
  plan text not null check (plan in ('free', 'plus', 'pro', 'team')),
  grant_allocation jsonb not null default '[]'::jsonb,
  provider_call_performed boolean not null,
  provider_credits_used integer,
  outcome text not null check (outcome in ('success', 'business_error', 'provider_error', 'limit_reached')),
  created_at timestamptz not null default now(),
  check ((account_id is not null) <> (anonymous_identity_hash is not null))
);

alter table public.account_entitlements enable row level security;
alter table public.credit_grants enable row level security;
alter table public.credit_reservations enable row level security;
alter table public.credit_reservation_allocations enable row level security;
alter table public.usage_ledger enable row level security;

revoke all on public.account_entitlements from anon, authenticated;
revoke all on public.credit_grants from anon, authenticated;
revoke all on public.credit_reservations from anon, authenticated;
revoke all on public.credit_reservation_allocations from anon, authenticated;
revoke all on public.usage_ledger from anon, authenticated;
grant all on public.account_entitlements to service_role;
grant all on public.credit_grants to service_role;
grant all on public.credit_reservations to service_role;
grant all on public.credit_reservation_allocations to service_role;
grant all on public.usage_ledger to service_role;
grant usage, select on sequence public.usage_ledger_id_seq to service_role;

create or replace function public.create_monthly_credit_grant(
  p_account_id uuid,
  p_plan text,
  p_period_start timestamptz,
  p_period_end timestamptz,
  p_external_reference text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_credits integer;
  v_id uuid;
begin
  v_credits := case p_plan when 'plus' then 1000 when 'pro' then 3000 when 'team' then 8000 else null end;
  if v_credits is null or p_period_end <= p_period_start then
    raise exception 'INVALID_MONTHLY_GRANT';
  end if;
  insert into public.credit_grants (
    account_id, source, credits_total, credits_remaining,
    billing_period_start, billing_period_end, expires_at, external_reference
  ) values (
    p_account_id, 'monthly', v_credits, v_credits,
    p_period_start, p_period_end, p_period_end, p_external_reference
  ) on conflict (account_id, source, external_reference)
    do update set external_reference = excluded.external_reference
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.create_credit_pack_grant(
  p_account_id uuid,
  p_pack text,
  p_purchased_at timestamptz,
  p_external_reference text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_credits integer;
  v_id uuid;
begin
  v_credits := case p_pack when 'pack_1000' then 1000 when 'pack_2500' then 2500 else null end;
  if v_credits is null then raise exception 'INVALID_CREDIT_PACK'; end if;
  insert into public.credit_grants (
    account_id, source, credits_total, credits_remaining, expires_at, external_reference
  ) values (
    p_account_id, p_pack, v_credits, v_credits,
    p_purchased_at + interval '12 months', p_external_reference
  ) on conflict (account_id, source, external_reference)
    do update set external_reference = excluded.external_reference
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.reserve_profile_credits(
  p_account_id uuid,
  p_operation_id uuid,
  p_credits integer
) returns table (reservation_id uuid, allocations jsonb)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_reservation_id uuid;
  v_remaining integer := p_credits;
  v_take integer;
  v_grant record;
begin
  if p_credits <= 0 then raise exception 'INVALID_CREDIT_AMOUNT'; end if;

  select id into v_reservation_id
    from public.credit_reservations where operation_id = p_operation_id;
  if found then
    return query select v_reservation_id,
      coalesce(jsonb_agg(jsonb_build_object(
        'grantId', a.grant_id, 'credits', a.credits, 'expiresAt', g.expires_at
      ) order by g.expires_at, g.created_at, g.id), '[]'::jsonb)
      from public.credit_reservation_allocations a
      join public.credit_grants g on g.id = a.grant_id
      where a.reservation_id = v_reservation_id;
    return;
  end if;

  -- Lock every eligible grant in deterministic earliest-expiry order.
  perform id from public.credit_grants
    where account_id = p_account_id and credits_remaining > 0 and expires_at > now()
    order by expires_at asc, created_at asc, id asc
    for update;

  if coalesce((select sum(credits_remaining) from public.credit_grants
      where account_id = p_account_id and credits_remaining > 0 and expires_at > now()), 0) < p_credits then
    raise exception 'INSUFFICIENT_CREDITS';
  end if;

  insert into public.credit_reservations(account_id, operation_id, credits)
    values (p_account_id, p_operation_id, p_credits)
    returning id into v_reservation_id;

  for v_grant in
    select id, credits_remaining from public.credit_grants
      where account_id = p_account_id and credits_remaining > 0 and expires_at > now()
      order by expires_at asc, created_at asc, id asc
  loop
    exit when v_remaining = 0;
    v_take := least(v_remaining, v_grant.credits_remaining);
    update public.credit_grants set credits_remaining = credits_remaining - v_take where id = v_grant.id;
    insert into public.credit_reservation_allocations(reservation_id, grant_id, credits)
      values (v_reservation_id, v_grant.id, v_take);
    v_remaining := v_remaining - v_take;
  end loop;

  return query select v_reservation_id,
    jsonb_agg(jsonb_build_object(
      'grantId', a.grant_id, 'credits', a.credits, 'expiresAt', g.expires_at
    ) order by g.expires_at, g.created_at, g.id)
    from public.credit_reservation_allocations a
    join public.credit_grants g on g.id = a.grant_id
    where a.reservation_id = v_reservation_id;
end;
$$;

create or replace function public.commit_credit_reservation(p_reservation_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.credit_reservations
    set status = 'committed', finalized_at = now()
    where id = p_reservation_id and status = 'reserved';
end;
$$;

create or replace function public.release_credit_reservation(p_reservation_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_account_id uuid;
begin
  select account_id into v_account_id from public.credit_reservations
    where id = p_reservation_id and status = 'reserved' for update;
  if not found then return; end if;

  perform g.id from public.credit_grants g
    join public.credit_reservation_allocations a on a.grant_id = g.id
    where a.reservation_id = p_reservation_id
    order by g.id for update of g;
  update public.credit_grants g
    set credits_remaining = g.credits_remaining + a.credits
    from public.credit_reservation_allocations a
    where a.reservation_id = p_reservation_id and a.grant_id = g.id;
  update public.credit_reservations
    set status = 'released', finalized_at = now()
    where id = p_reservation_id;
end;
$$;

revoke all on function public.create_monthly_credit_grant(uuid,text,timestamptz,timestamptz,text) from public, anon, authenticated;
revoke all on function public.create_credit_pack_grant(uuid,text,timestamptz,text) from public, anon, authenticated;
revoke all on function public.reserve_profile_credits(uuid,uuid,integer) from public, anon, authenticated;
revoke all on function public.commit_credit_reservation(uuid) from public, anon, authenticated;
revoke all on function public.release_credit_reservation(uuid) from public, anon, authenticated;
grant execute on function public.create_monthly_credit_grant(uuid,text,timestamptz,timestamptz,text) to service_role;
grant execute on function public.create_credit_pack_grant(uuid,text,timestamptz,text) to service_role;
grant execute on function public.reserve_profile_credits(uuid,uuid,integer) to service_role;
grant execute on function public.commit_credit_reservation(uuid) to service_role;
grant execute on function public.release_credit_reservation(uuid) to service_role;
