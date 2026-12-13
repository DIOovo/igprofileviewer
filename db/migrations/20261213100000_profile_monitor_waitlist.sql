begin;

create table public.profile_monitor_waitlist (
  email text primary key,
  locale text not null check (locale in ('en', 'de', 'fr', 'pt-br', 'es')),
  confirmation_id uuid not null unique default gen_random_uuid(),
  confirmation_sent_at timestamptz,
  created_at timestamptz not null default now()
);

revoke all on public.profile_monitor_waitlist from public;
alter table public.profile_monitor_waitlist enable row level security;

commit;
