-- Additive Dodo integration. Apply after the existing billing/Pass migrations.
-- Does not replace the Waffo processor or alter existing grants/subscriptions.
begin;

alter table public.billing_webhook_events drop constraint if exists billing_webhook_events_provider_check;
alter table public.billing_webhook_events add constraint billing_webhook_events_provider_check
  check (provider in ('waffo', 'dodo'));

create table if not exists public.dodo_checkout_intents (
  account_id uuid not null references public.app_users(id),
  intent_id uuid not null,
  sku text not null check (sku in ('plus_monthly','plus_yearly','pro_monthly','pro_yearly','team_monthly','team_yearly','credits_1000','credits_2500')),
  product_id text not null,
  currency text not null check (currency in ('USD','EUR')),
  session_id text unique,
  checkout_url text,
  created_at timestamptz not null default now(),
  primary key (account_id,intent_id)
);

-- A separate unique payment ID prevents different event IDs from fulfilling
-- the same payment twice. Subscription references are provider-namespaced.
create table if not exists public.dodo_payment_fulfillments (
  payment_id text primary key,
  account_id uuid not null,
  intent_id uuid not null,
  subscription_id text,
  fulfilled_at timestamptz not null default now(),
  foreign key (account_id,intent_id) references public.dodo_checkout_intents(account_id,intent_id)
);
revoke all on public.dodo_checkout_intents, public.dodo_payment_fulfillments from public;

create or replace function public.process_dodo_webhook_event(
  p_event_id text, p_event_type text, p_account_id uuid, p_intent_id uuid,
  p_product_id text, p_payment_id text, p_subscription_id text,
  p_period_start timestamptz, p_period_end timestamptz, p_status text
) returns text
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_event_id bigint;
  v_event_status text;
  v_sku text;
  v_plan text;
  v_ref text;
  v_grant_end timestamptz;
  v_rows integer;
begin
  if coalesce(p_event_id,'')='' or coalesce(p_event_type,'')='' then
    raise exception 'INVALID_DODO_EVENT';
  end if;
  insert into public.billing_webhook_events(provider,external_event_id,event_type,external_order_id,external_subscription_id)
  values ('dodo',p_event_id,p_event_type,p_payment_id,p_subscription_id)
  on conflict (provider,external_event_id) do nothing returning id into v_event_id;
  if v_event_id is null then
    select id,status into v_event_id,v_event_status from public.billing_webhook_events
    where provider='dodo' and external_event_id=p_event_id for update;
    if v_event_status='processed' then return 'duplicate'; end if;
  end if;
  if p_event_type='ignored' then
    update public.billing_webhook_events set status='processed',processed_at=now() where id=v_event_id;
    return 'ignored';
  end if;

  -- Serializes grants/status transitions for this account across all Dodo events.
  perform pg_advisory_xact_lock(hashtextextended(p_account_id::text, 0));
  select sku into v_sku from public.dodo_checkout_intents
   where account_id=p_account_id and intent_id=p_intent_id and product_id=p_product_id;
  if v_sku is null then raise exception 'DODO_UNTRUSTED_INTENT'; end if;
  v_ref := 'dodo:' || p_subscription_id;

  if p_event_type='payment.succeeded' then
    if coalesce(p_payment_id,'')='' then raise exception 'DODO_PAYMENT_REQUIRED'; end if;
    insert into public.dodo_payment_fulfillments(payment_id,account_id,intent_id,subscription_id)
    values(p_payment_id,p_account_id,p_intent_id,p_subscription_id) on conflict (payment_id) do nothing;
    get diagnostics v_rows = row_count;
    if v_rows=0 then
      update public.billing_webhook_events set status='processed',processed_at=now() where id=v_event_id;
      return 'duplicate';
    end if;
    if v_sku in ('credits_1000','credits_2500') then
      if p_subscription_id is not null then raise exception 'INVALID_DODO_PACK'; end if;
      perform public.create_credit_pack_grant(p_account_id,
        case v_sku when 'credits_1000' then 'pack_1000' else 'pack_2500' end,
        now(),'dodo:' || p_payment_id);
    else
      if coalesce(p_subscription_id,'')='' or p_period_start is null or p_period_end is null
        or p_period_end<=p_period_start or p_status is null
        or p_status not in ('active','paused','canceled','expired') then raise exception 'INVALID_DODO_PERIOD'; end if;
      v_plan := split_part(v_sku,'_',1);
      -- Do not regress an entitlement when an older renewal arrives late.
      if not exists (select 1 from public.account_entitlements where account_id=p_account_id
          and billing_period_start>p_period_start) then
        perform public.upsert_account_entitlement(p_account_id,v_plan,p_status,p_period_start,p_period_end,v_ref);
      end if;
      if v_sku like '%_yearly' then
        v_grant_end := least(((p_period_start at time zone 'UTC')+interval '1 month') at time zone 'UTC',p_period_end);
        v_ref := v_ref || ':' || to_char(p_period_start at time zone 'UTC','YYYY-MM-DD');
      else
        v_grant_end := p_period_end;
        v_ref := v_ref || ':' || to_char(p_period_start at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US');
      end if;
      perform public.create_monthly_credit_grant(p_account_id,v_plan,p_period_start,v_grant_end,v_ref);
    end if;
  elsif p_event_type='subscription.status' then
    if coalesce(p_subscription_id,'')='' or p_status not in ('active','paused','canceled','expired') then
      raise exception 'INVALID_DODO_STATUS';
    end if;
    -- Current API state, checked by the server; status events never grant credits.
    perform public.update_entitlement_status(p_account_id,v_ref,p_status);
  else
    raise exception 'INVALID_DODO_ACTION';
  end if;
  update public.billing_webhook_events set status='processed',processed_at=now() where id=v_event_id;
  return 'fulfilled';
end;
$$;
revoke all on function public.process_dodo_webhook_event(text,text,uuid,uuid,text,text,text,timestamptz,timestamptz,text) from public;
-- SECURITY INVOKER: apply using the runtime role's owner (as existing billing
-- migrations do), or explicitly GRANT the two tables and RPC to that role only.
commit;
