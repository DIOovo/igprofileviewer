begin;

alter table public.profile_monitor_waitlist
  add column monitor_slot smallint unique check (monitor_slot between 1 and 20),
  add column monitor_username text check (monitor_username ~ '^[a-z0-9._]{1,30}$'),
  add column monitor_account_id text,
  add column monitor_watermark timestamptz,
  add column monitor_stopped_at timestamptz;

create table public.profile_monitor_checks (
  username text primary key,
  checked_day date not null,
  available boolean,
  account_id text
);

create table public.profile_monitor_mail (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.profile_monitor_waitlist(confirmation_id) on delete cascade,
  kind text not null check (kind in ('invite', 'updates')),
  checked_day date not null default (now() at time zone 'utc')::date,
  links text[] not null default '{}',
  first_attempt_at timestamptz,
  lease_until timestamptz,
  sent_at timestamptz,
  unique (application_id, kind, checked_day)
);

create unique index profile_monitor_one_invite
  on public.profile_monitor_mail (application_id) where kind = 'invite';

revoke all on public.profile_monitor_checks, public.profile_monitor_mail from public;
alter table public.profile_monitor_checks enable row level security;
alter table public.profile_monitor_mail enable row level security;

commit;
