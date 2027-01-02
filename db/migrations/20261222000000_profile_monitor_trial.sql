begin;

alter table public.profile_monitor_waitlist
  add column monitor_trial_requested_at timestamptz,
  add column monitor_trial_ends_at timestamptz,
  add constraint profile_monitor_trial_requires_request
    check (monitor_trial_ends_at is null or monitor_trial_requested_at is not null);

create function public.start_profile_monitor_trial(p_email text, p_locale text, p_username text)
returns boolean
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  -- Bound unattended upstream spend across Workers while accepting guest trials.
  perform pg_advisory_xact_lock(1193387346, 1);
  if (
    select count(*) from public.profile_monitor_waitlist
    where monitor_trial_ends_at >= date_trunc('day', statement_timestamp(), 'UTC') + interval '168 hours'
  ) >= 20 then
    return false;
  end if;

  insert into public.profile_monitor_waitlist as w
    (email, locale, monitor_username, monitor_trial_requested_at, monitor_trial_ends_at)
  values (p_email, p_locale, p_username, statement_timestamp(), statement_timestamp() + interval '168 hours')
  on conflict (email) do update set
    monitor_username = coalesce(w.monitor_username, excluded.monitor_username),
    monitor_trial_requested_at = coalesce(w.monitor_trial_requested_at, excluded.monitor_trial_requested_at),
    monitor_trial_ends_at = excluded.monitor_trial_ends_at
  where w.monitor_slot is null and w.monitor_stopped_at is null and w.monitor_trial_ends_at is null;

  return true;
end;
$$;
revoke all on function public.start_profile_monitor_trial(text, text, text) from public;

commit;
