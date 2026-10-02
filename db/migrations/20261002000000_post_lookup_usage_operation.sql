begin;

alter table public.usage_ledger
  drop constraint usage_ledger_operation_check;

alter table public.usage_ledger
  add constraint usage_ledger_operation_check
  check (operation in ('profile_lookup', 'post_lookup'));

commit;
