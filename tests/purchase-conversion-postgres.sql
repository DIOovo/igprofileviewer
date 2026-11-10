-- Run only in an isolated database after all real migrations.
insert into public.app_users(id,auth_provider_user_id) values
('00000000-0000-4000-8000-000000000001','purchase-test-a'),
('00000000-0000-4000-8000-000000000002','purchase-test-b');
insert into public.purchase_conversion_receipts(provider,account_id,intent_id,payment_id,sku)
values ('dodo','00000000-0000-4000-8000-000000000001',
 '00000000-0000-4000-8000-000000000011','pay_unique','credits_1000')
on conflict do nothing;
-- Same order with a new callback / intent cannot create a second receipt.
insert into public.purchase_conversion_receipts(provider,account_id,intent_id,payment_id,sku)
values ('dodo','00000000-0000-4000-8000-000000000001',
 '00000000-0000-4000-8000-000000000012','pay_unique','credits_1000')
on conflict do nothing;
-- Same checkout with another provider payment callback cannot duplicate it.
insert into public.purchase_conversion_receipts(provider,account_id,intent_id,payment_id,sku)
values ('dodo','00000000-0000-4000-8000-000000000001',
 '00000000-0000-4000-8000-000000000011','pay_other','credits_1000')
on conflict do nothing;
do $$
declare n integer;
begin
  assert (select count(*)=1 from public.purchase_conversion_receipts);
  update public.purchase_conversion_receipts set claimed_at=now()
  where provider='dodo' and account_id='00000000-0000-4000-8000-000000000002'
    and intent_id='00000000-0000-4000-8000-000000000011' and claimed_at is null;
  get diagnostics n = row_count;
  assert n=0;
  assert (select claimed_at is null from public.purchase_conversion_receipts);
  assert not exists(select 1 from information_schema.role_table_grants
    where table_schema='public' and table_name='purchase_conversion_receipts' and grantee='PUBLIC');
  assert (select relrowsecurity from pg_class where oid='public.purchase_conversion_receipts'::regclass);
end $$;
