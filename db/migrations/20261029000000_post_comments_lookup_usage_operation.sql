begin;

alter table public.usage_ledger
  drop constraint usage_ledger_operation_check;

alter table public.usage_ledger
  add constraint usage_ledger_operation_check
  check (operation in (
    'profile_lookup',
    'post_lookup',
    'post_comments_lookup',
    'highlights_list_lookup',
    'highlight_detail_lookup',
    'story_lookup'
  ));

commit;
