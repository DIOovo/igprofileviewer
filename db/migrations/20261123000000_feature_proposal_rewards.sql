begin;

create table public.feature_proposals (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.app_users(id) on delete cascade,
  goal text not null check (char_length(goal) between 5 and 300),
  blocker text not null check (char_length(blocker) between 5 and 500),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  accepted_by text,
  check ((accepted_at is null) = (accepted_by is null))
);

create unique index feature_proposals_submission_idx
  on public.feature_proposals (account_id, md5(goal), md5(blocker));
create index feature_proposals_account_idx
  on public.feature_proposals (account_id, created_at desc);
create index feature_proposals_inbox_idx
  on public.feature_proposals ((accepted_at is not null), created_at desc);

revoke all on public.feature_proposals from public;
alter table public.feature_proposals enable row level security;

alter table public.credit_grants
  drop constraint credit_grants_source_check,
  add constraint credit_grants_source_check
    check (source in ('monthly', 'pack_1000', 'pack_2500', 'feature_reward'));

create index credit_grants_feature_reward_idx
  on public.credit_grants (account_id, expires_at desc)
  where source = 'feature_reward';

commit;
