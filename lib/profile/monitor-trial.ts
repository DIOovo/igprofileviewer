import "server-only";

import type { Locale } from "@/i18n/config";
import type { DatabaseClient } from "@/lib/db";

export const PAID_MONITOR_ACCESS = `exists (
  select 1 from public.profile_monitor_orders o
  where o.application_id = w.confirmation_id
    and o.provider_status in ('active', 'canceling') and o.paid_until > statement_timestamp()
    and (o.refunded_until is null or o.paid_until > o.refunded_until)
)`;

export const MONITOR_HAS_ACCESS = `(
  w.monitor_slot is not null or w.monitor_trial_ends_at > statement_timestamp()
  or ${PAID_MONITOR_ACCESS}
)`;

export function monitorTrialEnabled() {
  return process.env.PROFILE_MONITOR_TRIAL_ENABLED === "true"
    && process.env.PROFILE_MONITOR_ENABLED === "true"
    && process.env.PROFILE_MONITOR_WAITLIST_ENABLED === "true";
}

export async function requestMonitorTrial(db: DatabaseClient, email: string, locale: Locale, username: string) {
  const [row] = await db.query<{ admitted: boolean }>(
    "select public.start_profile_monitor_trial($1, $2, $3) as admitted", [email, locale, username],
  );
  return row?.admitted === true;
}

export async function startRequestedMonitorTrial(db: DatabaseClient, email: string, username: string) {
  await db.query(
    `update public.profile_monitor_waitlist
     set monitor_username = $2, monitor_trial_ends_at = statement_timestamp() + interval '168 hours'
     where email = $1 and monitor_trial_requested_at is not null and monitor_trial_ends_at is null
       and monitor_username is null and monitor_slot is null and monitor_stopped_at is null`,
    [email, username],
  );
}
