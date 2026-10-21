-- Grant every authenticated account one non-expiring welcome Pass, at most once.
-- The deterministic source key is both the audit marker and the idempotency key,
-- so recording the claim and increasing the balance are one atomic insert.

create or replace function public.grant_login_welcome_pass(p_account_id uuid)
returns boolean
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  insert into public.one_time_pass_grants (account_id, source_order_id)
  values (p_account_id, 'login_welcome_pass:' || p_account_id::text)
  on conflict (source_order_id) do nothing;

  return found;
end;
$$;

revoke all on function public.grant_login_welcome_pass(uuid) from public;
