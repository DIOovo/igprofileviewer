alter table public.app_users
  add column if not exists analytics_internal boolean not null default false;
