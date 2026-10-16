-- One-Time Pass grants and reservations are independent from credit grants.
-- A paid order creates one non-expiring grant. A task atomically reserves one
-- grant, commits it only after success, or restores it after failure. Operation
-- IDs and lease tokens make retries and concurrent requests safe.

create table if not exists public.one_time_pass_grants (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.app_users(id) on delete cascade,
  source_order_id text not null unique,
  passes_total integer not null default 1 check (passes_total = 1),
  passes_remaining integer not null default 1
    check (passes_remaining between 0 and passes_total),
  created_at timestamptz not null default now()
);

create index if not exists one_time_pass_grants_available_idx
  on public.one_time_pass_grants (account_id, created_at, id)
  where passes_remaining > 0;

create table if not exists public.one_time_pass_reservations (
  id uuid primary key default gen_random_uuid(),
  operation_id uuid not null unique,
  account_id uuid not null references public.app_users(id) on delete cascade,
  grant_id bigint not null references public.one_time_pass_grants(id),
  operation text not null check (operation in (
    'profile_lookup',
    'post_lookup',
    'highlights_list_lookup',
    'highlight_detail_lookup',
    'story_lookup'
  )),
  request_fingerprint text not null,
  allowed_continuation_fingerprints text[] not null default '{}',
  continuation_fingerprint text,
  continuation_started_at timestamptz,
  lease_token uuid not null,
  status text not null default 'reserved'
    check (status in ('reserved', 'committed', 'released')),
  reserved_at timestamptz not null default now(),
  committed_at timestamptz,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists one_time_pass_reservations_account_idx
  on public.one_time_pass_reservations (account_id, created_at desc);

revoke all on public.one_time_pass_grants from public;
revoke all on public.one_time_pass_reservations from public;

create or replace function public.one_time_pass_balance(p_account_id uuid)
returns integer
language sql stable security invoker set search_path = public, pg_temp as $$
  select (
    coalesce((
      select sum(passes_remaining)
        from public.one_time_pass_grants
       where account_id = p_account_id
    ), 0)
    + coalesce((
      select count(*)
        from public.one_time_pass_reservations
       where account_id = p_account_id
         and status = 'reserved'
         and reserved_at <= now() - interval '15 minutes'
    ), 0)
  )::integer;
$$;

create or replace function public.reserve_one_time_pass(
  p_account_id uuid,
  p_operation_id uuid,
  p_operation text,
  p_request_fingerprint text
) returns table(reservation_id uuid, lease_token uuid, outcome text)
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_existing public.one_time_pass_reservations%rowtype;
  v_stale public.one_time_pass_reservations%rowtype;
  v_grant_id bigint;
  v_reservation_id uuid;
  v_lease_token uuid := gen_random_uuid();
begin
  if p_operation not in (
    'profile_lookup', 'post_lookup', 'highlights_list_lookup',
    'highlight_detail_lookup', 'story_lookup'
  ) or coalesce(p_request_fingerprint, '') = '' then
    raise exception 'INVALID_PASS_OPERATION';
  end if;

  -- Serialize all Pass mutations for this account. This protects a single
  -- remaining Pass even when different task IDs arrive concurrently.
  perform pg_advisory_xact_lock(hashtextextended(p_account_id::text, 0));

  -- A crashed request cannot permanently hide a Pass. Any later task for the
  -- same account reclaims leases that have been abandoned for 15 minutes.
  for v_stale in
    select * from public.one_time_pass_reservations
     where account_id = p_account_id
       and status = 'reserved'
       and reserved_at <= now() - interval '15 minutes'
     for update
  loop
    update public.one_time_pass_grants
       set passes_remaining = least(passes_total, passes_remaining + 1)
     where id = v_stale.grant_id;
    update public.one_time_pass_reservations
       set status = 'released', released_at = now(), updated_at = now()
     where id = v_stale.id;
  end loop;

  select * into v_existing
    from public.one_time_pass_reservations
   where operation_id = p_operation_id
   for update;

  if found then
    if v_existing.account_id <> p_account_id
       or v_existing.operation <> p_operation
       or v_existing.request_fingerprint <> p_request_fingerprint then
      raise exception 'PASS_OPERATION_MISMATCH';
    end if;

    if v_existing.status = 'committed' then
      return query select v_existing.id, null::uuid, 'already_committed'::text;
      return;
    end if;

    if v_existing.status = 'reserved'
       and v_existing.reserved_at > now() - interval '15 minutes' then
      return query select v_existing.id, null::uuid, 'in_progress'::text;
      return;
    end if;

  end if;

  select id into v_grant_id
    from public.one_time_pass_grants
   where account_id = p_account_id
     and passes_remaining > 0
   order by created_at asc, id asc
   for update
   limit 1;

  if v_grant_id is null then
    return query select null::uuid, null::uuid, 'no_pass'::text;
    return;
  end if;

  update public.one_time_pass_grants
     set passes_remaining = passes_remaining - 1
   where id = v_grant_id;

  if v_existing.id is not null then
    update public.one_time_pass_reservations
       set grant_id = v_grant_id,
           lease_token = v_lease_token,
           status = 'reserved',
           reserved_at = now(),
           committed_at = null,
           released_at = null,
           allowed_continuation_fingerprints = '{}',
           continuation_fingerprint = null,
           continuation_started_at = null,
           updated_at = now()
     where id = v_existing.id
     returning id into v_reservation_id;
  else
    insert into public.one_time_pass_reservations (
      operation_id, account_id, grant_id, operation,
      request_fingerprint, lease_token
    ) values (
      p_operation_id, p_account_id, v_grant_id, p_operation,
      p_request_fingerprint, v_lease_token
    ) returning id into v_reservation_id;
  end if;

  return query select v_reservation_id, v_lease_token, 'reserved'::text;
end;
$$;

create or replace function public.prepare_highlights_pass(
  p_reservation_id uuid,
  p_lease_token uuid,
  p_allowed_fingerprints text[]
) returns boolean
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if coalesce(cardinality(p_allowed_fingerprints), 0) < 1
     or cardinality(p_allowed_fingerprints) > 500
     or exists (
       select 1 from unnest(p_allowed_fingerprints) value
        where coalesce(value, '') = ''
     ) then
    raise exception 'INVALID_HIGHLIGHTS_PASS_TARGETS';
  end if;

  update public.one_time_pass_reservations
     set allowed_continuation_fingerprints = array(
           select distinct value from unnest(p_allowed_fingerprints) value
         ),
         reserved_at = now(),
         updated_at = now()
   where id = p_reservation_id
     and lease_token = p_lease_token
     and operation = 'highlights_list_lookup'
     and status = 'reserved'
     and continuation_fingerprint is null;
  return found;
end;
$$;

create or replace function public.claim_highlight_detail_pass(
  p_account_id uuid,
  p_operation_id uuid,
  p_list_fingerprint text,
  p_highlight_fingerprint text
) returns table(reservation_id uuid, lease_token uuid, outcome text)
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_reservation public.one_time_pass_reservations%rowtype;
begin
  if coalesce(p_list_fingerprint, '') = '' or coalesce(p_highlight_fingerprint, '') = '' then
    raise exception 'INVALID_HIGHLIGHT_PASS_TARGET';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_account_id::text, 0));
  select * into v_reservation
    from public.one_time_pass_reservations
   where operation_id = p_operation_id
   for update;

  if not found
     or v_reservation.account_id <> p_account_id
     or v_reservation.operation <> 'highlights_list_lookup'
     or v_reservation.request_fingerprint <> p_list_fingerprint then
    return query select null::uuid, null::uuid, 'unauthorized'::text;
    return;
  end if;

  if v_reservation.status = 'committed' then
    if v_reservation.continuation_fingerprint = p_highlight_fingerprint then
      return query select v_reservation.id, null::uuid, 'already_committed'::text;
    else
      return query select v_reservation.id, null::uuid, 'different_detail'::text;
    end if;
    return;
  end if;

  if v_reservation.status <> 'reserved' then
    return query select v_reservation.id, null::uuid, 'expired'::text;
    return;
  end if;

  if v_reservation.reserved_at <= now() - interval '15 minutes' then
    update public.one_time_pass_grants
       set passes_remaining = least(passes_total, passes_remaining + 1)
     where id = v_reservation.grant_id;
    update public.one_time_pass_reservations
       set status = 'released', released_at = now(), updated_at = now()
     where id = v_reservation.id;
    return query select v_reservation.id, null::uuid, 'expired'::text;
    return;
  end if;

  if not (p_highlight_fingerprint = any(v_reservation.allowed_continuation_fingerprints)) then
    return query select v_reservation.id, null::uuid, 'unauthorized'::text;
    return;
  end if;

  if v_reservation.continuation_fingerprint is null then
    update public.one_time_pass_reservations
       set continuation_fingerprint = p_highlight_fingerprint,
           continuation_started_at = now(),
           reserved_at = now(),
           updated_at = now()
     where id = v_reservation.id;
    return query select v_reservation.id, v_reservation.lease_token, 'reserved'::text;
    return;
  end if;

  if v_reservation.continuation_fingerprint = p_highlight_fingerprint then
    return query select v_reservation.id, null::uuid, 'in_progress'::text;
  else
    return query select v_reservation.id, null::uuid, 'different_detail'::text;
  end if;
end;
$$;

create or replace function public.commit_one_time_pass(
  p_reservation_id uuid,
  p_lease_token uuid
) returns boolean
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  update public.one_time_pass_reservations
     set status = 'committed', committed_at = now(), updated_at = now()
   where id = p_reservation_id
     and lease_token = p_lease_token
     and status = 'reserved';
  return found;
end;
$$;

create or replace function public.release_one_time_pass(
  p_reservation_id uuid,
  p_lease_token uuid
) returns boolean
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_reservation public.one_time_pass_reservations%rowtype;
  v_account_id uuid;
begin
  select account_id into v_account_id
    from public.one_time_pass_reservations
   where id = p_reservation_id;

  if v_account_id is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_account_id::text, 0));

  select * into v_reservation
    from public.one_time_pass_reservations
   where id = p_reservation_id
   for update;

  if not found
     or v_reservation.status <> 'reserved'
     or v_reservation.lease_token <> p_lease_token then
    return false;
  end if;

  update public.one_time_pass_grants
     set passes_remaining = least(passes_total, passes_remaining + 1)
   where id = v_reservation.grant_id;
  update public.one_time_pass_reservations
     set status = 'released', released_at = now(), updated_at = now()
   where id = v_reservation.id;
  return true;
end;
$$;

-- Extend the existing atomic Waffo processor. The signature is unchanged, so
-- the deployed Next.js webhook call remains compatible.
create or replace function public.process_waffo_webhook_event(
  p_external_event_id text,
  p_event_type text,
  p_order_id text,
  p_identity text,
  p_sku text,
  p_action text,
  p_plan text,
  p_billing_interval text,
  p_period_start timestamptz,
  p_period_end timestamptz,
  p_grant_reference text,
  p_pack_source text,
  p_entitlement_status text
) returns text
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_delivery_id bigint;
  v_delivery_status text;
  v_account_id uuid;
  v_grant_end timestamptz;
begin
  if coalesce(p_external_event_id, '') = '' or coalesce(p_event_type, '') = '' then
    raise exception 'INVALID_WAFFO_EVENT';
  end if;

  insert into public.billing_webhook_events (
    provider, external_event_id, event_type, external_order_id, external_subscription_id
  ) values (
    'waffo', p_external_event_id, p_event_type, p_order_id,
    case when p_event_type like 'subscription.%' then p_order_id else null end
  )
  on conflict (provider, external_event_id) do nothing
  returning id, status into v_delivery_id, v_delivery_status;

  if v_delivery_id is null then
    select id, status into v_delivery_id, v_delivery_status
      from public.billing_webhook_events
     where provider = 'waffo' and external_event_id = p_external_event_id
     for update;

    if v_delivery_status = 'processed' then return 'duplicate'; end if;
    update public.billing_webhook_events
       set status = 'received', processed_at = null
     where id = v_delivery_id;
  end if;

  if p_action = 'ignored' then
    update public.billing_webhook_events
       set status = 'processed', processed_at = now()
     where id = v_delivery_id;
    return 'ignored';
  end if;

  if p_identity is null
     or p_identity !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'WAFFO_IDENTITY_MISSING';
  end if;

  select id into v_account_id from public.app_users where id = p_identity::uuid;
  if v_account_id is null then raise exception 'WAFFO_ACCOUNT_NOT_FOUND'; end if;

  case p_action
    when 'credit_pack' then
      if coalesce(p_order_id, '') = ''
         or not coalesce(
           (p_sku = 'credits_1000' and p_pack_source = 'pack_1000')
           or (p_sku = 'credits_2500' and p_pack_source = 'pack_2500'), false
         ) then raise exception 'INVALID_WAFFO_CREDIT_PACK'; end if;
      perform public.create_credit_pack_grant(v_account_id, p_pack_source, now(), p_order_id);

    when 'one_time_pass' then
      if p_sku <> 'pass_1' or coalesce(p_order_id, '') = '' then
        raise exception 'INVALID_WAFFO_ONE_TIME_PASS';
      end if;
      insert into public.one_time_pass_grants (account_id, source_order_id)
      values (v_account_id, p_order_id)
      on conflict (source_order_id) do nothing;

    when 'subscription' then
      if not coalesce(
           (p_sku = 'plus_monthly' and p_plan = 'plus' and p_billing_interval = 'monthly')
           or (p_sku = 'plus_yearly' and p_plan = 'plus' and p_billing_interval = 'yearly')
           or (p_sku = 'pro_monthly' and p_plan = 'pro' and p_billing_interval = 'monthly')
           or (p_sku = 'pro_yearly' and p_plan = 'pro' and p_billing_interval = 'yearly')
           or (p_sku = 'team_monthly' and p_plan = 'team' and p_billing_interval = 'monthly')
           or (p_sku = 'team_yearly' and p_plan = 'team' and p_billing_interval = 'yearly'), false
         )
         or p_period_start is null or p_period_end is null
         or p_period_end <= p_period_start or coalesce(p_order_id, '') = ''
         or coalesce(p_grant_reference, '') = '' then
        raise exception 'INVALID_WAFFO_SUBSCRIPTION';
      end if;
      perform public.upsert_account_entitlement(
        v_account_id, p_plan, 'active', p_period_start, p_period_end, p_order_id
      );
      v_grant_end := case
        when p_billing_interval = 'yearly' then least(p_period_start + interval '1 month', p_period_end)
        else p_period_end
      end;
      perform public.create_monthly_credit_grant(
        v_account_id, p_plan, p_period_start, v_grant_end, p_grant_reference
      );

    when 'status' then
      if p_entitlement_status not in ('canceled', 'paused') or coalesce(p_order_id, '') = '' then
        raise exception 'INVALID_WAFFO_STATUS';
      end if;
      perform public.update_entitlement_status(v_account_id, p_order_id, p_entitlement_status);
    else
      raise exception 'INVALID_WAFFO_ACTION';
  end case;

  update public.billing_webhook_events
     set status = 'processed', processed_at = now()
   where id = v_delivery_id;
  return 'fulfilled';
end;
$$;

revoke all on function public.one_time_pass_balance(uuid) from public;
revoke all on function public.reserve_one_time_pass(uuid,uuid,text,text) from public;
revoke all on function public.prepare_highlights_pass(uuid,uuid,text[]) from public;
revoke all on function public.claim_highlight_detail_pass(uuid,uuid,text,text) from public;
revoke all on function public.commit_one_time_pass(uuid,uuid) from public;
revoke all on function public.release_one_time_pass(uuid,uuid) from public;
revoke all on function public.process_waffo_webhook_event(
  text,text,text,text,text,text,text,text,timestamptz,timestamptz,text,text,text
) from public;
