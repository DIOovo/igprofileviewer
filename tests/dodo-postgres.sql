insert into public.app_users(id,auth_provider_user_id) values
('00000000-0000-4000-8000-000000000001','dodo-test-pack'),
('00000000-0000-4000-8000-000000000002','dodo-test-month'),
('00000000-0000-4000-8000-000000000003','dodo-test-year');
insert into public.dodo_checkout_intents(account_id,intent_id,sku,product_id,currency) values
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','credits_1000','pdt_pack','USD'),
('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000012','pro_monthly','pdt_month','USD'),
('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000013','team_yearly','pdt_year','EUR');

do $$
declare v text;
begin
  v := public.process_dodo_webhook_event('pack','payment.succeeded','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','pdt_pack','pay_pack',null,null,null,null);
  assert v='fulfilled';
  v := public.process_dodo_webhook_event('pack','payment.succeeded','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','pdt_pack','pay_pack',null,null,null,null);
  assert v='duplicate';
  v := public.process_dodo_webhook_event('pack_other_event','payment.succeeded','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','pdt_pack','pay_pack',null,null,null,null);
  assert v='duplicate';
  assert (select sum(credits_total)=1000 from public.credit_grants where account_id='00000000-0000-4000-8000-000000000001');
end $$;

-- Fail after the event/payment claim, inside the actual credit grant write.
create function public.fail_dodo_test_grant() returns trigger language plpgsql as $$
begin if new.external_reference='dodo:pay_retry' then raise exception 'SIMULATED_GRANT_FAILURE'; end if; return new; end $$;
create trigger fail_dodo_test_grant before insert on public.credit_grants for each row execute function public.fail_dodo_test_grant();
do $$ begin
  begin
    perform public.process_dodo_webhook_event('retry','payment.succeeded','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','pdt_pack','pay_retry',null,null,null,null);
    raise exception 'EXPECTED_FAILURE';
  exception when others then assert sqlerrm='SIMULATED_GRANT_FAILURE'; end;
  assert not exists(select 1 from public.billing_webhook_events where provider='dodo' and external_event_id='retry');
  assert not exists(select 1 from public.dodo_payment_fulfillments where payment_id='pay_retry');
end $$;
drop trigger fail_dodo_test_grant on public.credit_grants;
drop function public.fail_dodo_test_grant();
select public.process_dodo_webhook_event('retry','payment.succeeded','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','pdt_pack','pay_retry',null,null,null,null);

select public.process_dodo_webhook_event('monthly','payment.succeeded','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000012','pdt_month','pay_month','sub_month','2026-11-10 12:58:55.224+00','2026-12-10 12:58:55.224+00','active');
select public.process_dodo_webhook_event('yearly','payment.succeeded','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000013','pdt_year','pay_year','sub_year','2026-11-10 12:58:55.224+00','2027-11-10 12:58:55.224+00','active');
do $$ begin
  assert (select credits_total=3000 from public.credit_grants where account_id='00000000-0000-4000-8000-000000000002');
  assert (select credits_total=8000 and billing_period_start='2026-11-10 12:58:55.224+00'::timestamptz and billing_period_end='2026-12-10 12:58:55.224+00'::timestamptz from public.credit_grants where account_id='00000000-0000-4000-8000-000000000003');
  assert (select billing_period_end='2027-11-10 12:58:55.224+00'::timestamptz from public.account_entitlements where account_id='00000000-0000-4000-8000-000000000003');
end $$;
-- Same key used by the existing yearly scheduler: no second first-month grant.
select public.create_monthly_credit_grant('00000000-0000-4000-8000-000000000003','team','2026-11-10 12:58:55.224+00','2026-12-10 12:58:55.224+00','dodo:sub_year:2026-11-10');
do $$ begin
  assert (select count(*)=1 from public.credit_grants where account_id='00000000-0000-4000-8000-000000000003');
  begin
    perform public.process_dodo_webhook_event('wrong_owner','payment.succeeded','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000011','pdt_pack','pay_wrong',null,null,null,null);
    raise exception 'EXPECTED_FAILURE';
  exception when others then assert sqlerrm='DODO_UNTRUSTED_INTENT'; end;
  assert not exists(select 1 from public.billing_webhook_events where external_event_id='wrong_owner');
end $$;
create role dodo_unauthorized;
do $$ begin
  assert not has_function_privilege('dodo_unauthorized','public.process_dodo_webhook_event(text,text,uuid,uuid,text,text,text,timestamptz,timestamptz,text)','EXECUTE');
  assert not has_table_privilege('dodo_unauthorized','public.dodo_checkout_intents','SELECT');
  assert not (select prosecdef from pg_proc where oid='public.process_dodo_webhook_event(text,text,uuid,uuid,text,text,text,timestamptz,timestamptz,text)'::regprocedure);
end $$;
