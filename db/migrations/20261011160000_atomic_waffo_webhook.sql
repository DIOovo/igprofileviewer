-- Process one Waffo delivery atomically. The event claim, account resolution,
-- entitlement/grant mutation, and processed marker commit together. Any error
-- rolls the entire call back, including a newly inserted claim, so Waffo can
-- safely retry the same event ID.
--
-- Existing `received` / `failed` rows are retryable. Existing `processed` rows
-- remain terminal. No orders, entitlements, grants, or delivery rows are deleted.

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
    select id, status
      into v_delivery_id, v_delivery_status
      from public.billing_webhook_events
     where provider = 'waffo'
       and external_event_id = p_external_event_id
     for update;

    if v_delivery_status = 'processed' then
      return 'duplicate';
    end if;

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

  select id into v_account_id
    from public.app_users
   where id = p_identity::uuid;

  if v_account_id is null then
    raise exception 'WAFFO_ACCOUNT_NOT_FOUND';
  end if;

  case p_action
    when 'credit_pack' then
      if coalesce(p_order_id, '') = ''
         or not coalesce(
           (p_sku = 'credits_1000' and p_pack_source = 'pack_1000')
           or (p_sku = 'credits_2500' and p_pack_source = 'pack_2500'),
           false
         ) then
        raise exception 'INVALID_WAFFO_CREDIT_PACK';
      end if;
      perform public.create_credit_pack_grant(v_account_id, p_pack_source, now(), p_order_id);

    when 'subscription' then
      if not coalesce(
           (p_sku = 'plus_monthly' and p_plan = 'plus' and p_billing_interval = 'monthly')
           or (p_sku = 'plus_yearly' and p_plan = 'plus' and p_billing_interval = 'yearly')
           or (p_sku = 'pro_monthly' and p_plan = 'pro' and p_billing_interval = 'monthly')
           or (p_sku = 'pro_yearly' and p_plan = 'pro' and p_billing_interval = 'yearly')
           or (p_sku = 'team_monthly' and p_plan = 'team' and p_billing_interval = 'monthly')
           or (p_sku = 'team_yearly' and p_plan = 'team' and p_billing_interval = 'yearly'),
           false
         )
         or p_period_start is null
         or p_period_end is null
         or p_period_end <= p_period_start
         or coalesce(p_order_id, '') = ''
         or coalesce(p_grant_reference, '') = '' then
        raise exception 'INVALID_WAFFO_SUBSCRIPTION';
      end if;

      perform public.upsert_account_entitlement(
        v_account_id, p_plan, 'active', p_period_start, p_period_end, p_order_id
      );

      v_grant_end := case
        when p_billing_interval = 'yearly'
          then least(p_period_start + interval '1 month', p_period_end)
        else p_period_end
      end;
      perform public.create_monthly_credit_grant(
        v_account_id, p_plan, p_period_start, v_grant_end, p_grant_reference
      );

    when 'status' then
      if p_entitlement_status not in ('canceled', 'paused') or coalesce(p_order_id, '') = '' then
        raise exception 'INVALID_WAFFO_STATUS';
      end if;
      perform public.update_entitlement_status(
        v_account_id, p_order_id, p_entitlement_status
      );

    else
      raise exception 'INVALID_WAFFO_ACTION';
  end case;

  update public.billing_webhook_events
     set status = 'processed', processed_at = now()
   where id = v_delivery_id;

  return 'fulfilled';
end;
$$;

revoke all on function public.process_waffo_webhook_event(
  text,text,text,text,text,text,text,text,timestamptz,timestamptz,text,text,text
) from public;
