import "server-only";

import type { DatabaseClient } from "@/lib/db";
import { resendSender } from "@/lib/email/resend";
import { PAID_MONITOR_ACCESS } from "./monitor-trial";

export function monitorEnabled() {
  return process.env.PROFILE_MONITOR_ENABLED === "true";
}

export function monitorSender() {
  return resendSender(process.env.PROFILE_MONITOR_EMAIL_FROM?.trim() || process.env.GUEST_CREDITS_EMAIL_FROM);
}

export async function approveMonitorApplication(db: DatabaseClient, id: string) {
  const [mail] = await db.query<{ id: string }>(
    `with approved as (
       update public.profile_monitor_waitlist
       set monitor_slot = (
         select slot from generate_series(1, 20) as slots(slot)
         where not exists (select 1 from public.profile_monitor_waitlist w where w.monitor_slot = slots.slot)
         order by slot limit 1
       )
       where confirmation_id = $1 and monitor_slot is null and monitor_stopped_at is null
         and monitor_trial_requested_at is null
       returning confirmation_id, monitor_slot, monitor_username
     )
     insert into public.profile_monitor_mail (application_id, kind, links)
     select confirmation_id, 'invite',
       case when monitor_username is null then array[]::text[]
         else array['https://www.instagram.com/' || monitor_username || '/'] end
     from approved where monitor_slot is not null
     on conflict do nothing returning id`, [id],
  );
  return mail?.id ?? null;
}

export async function manageMonitor(db: DatabaseClient, email: string, action: "status" | "bind" | "stop", username: string | null) {
  if (action === "bind") {
    await db.query(
      `update public.profile_monitor_waitlist w set monitor_username = $2
       where w.email = $1 and monitor_slot is not null
         and monitor_stopped_at is null and monitor_username is null
         and monitor_trial_requested_at is null`, [email, username],
    );
  }
  if (action === "stop") {
    await db.query(
      `update public.profile_monitor_waitlist w set monitor_slot = null, monitor_stopped_at = now()
       where w.email = $1 and monitor_stopped_at is null
         and (w.monitor_slot is not null or w.monitor_trial_ends_at > statement_timestamp())
         and not ${PAID_MONITOR_ACCESS}`, [email],
    );
  }
  const [row] = await db.query<{ monitor_username: string | null; trial_ends_at: string | null; paid?: boolean; has_subscription?: boolean; state: MonitorState }>(
    `select monitor_username, monitor_trial_ends_at::text as trial_ends_at,
       paid.has_access as paid, exists (
         select 1 from public.profile_monitor_orders o where o.application_id = w.confirmation_id
           and o.provider_status in ('active', 'canceling', 'past_due')
       ) as has_subscription, case
       when monitor_stopped_at is not null then 'stopped'
       when monitor_trial_ends_at <= statement_timestamp() and not paid.has_access then 'trialExpired'
       when monitor_trial_requested_at is not null and monitor_trial_ends_at is null then 'trialReady'
       when monitor_username is null then 'ready'
       when checks.available = false or (checks.available = true and w.monitor_account_id is not null and w.monitor_account_id is distinct from checks.account_id) then 'feedUnavailable'
       when monitor_watermark is null then 'pending'
       else 'active'
     end as state
     from public.profile_monitor_waitlist w
     cross join lateral (select ${PAID_MONITOR_ACCESS} as has_access) paid
     left join public.profile_monitor_checks checks on checks.username = w.monitor_username
     where w.email = $1 and (monitor_slot is not null or monitor_stopped_at is not null or monitor_trial_requested_at is not null)`, [email],
  );
  if (action === "bind" && row?.monitor_username && row.monitor_username !== username) return { state: "conflict" } as const;
  return row ? { state: row.state, username: row.monitor_username,
    ...(row.trial_ends_at && !row.paid ? { trialEndsAt: new Date(row.trial_ends_at).toISOString() } : {}),
    ...(row.paid ? { paid: true } : {}),
    ...(row.has_subscription ? { hasSubscription: true } : {}),
  } : null;
}

export type MonitorState = "ready" | "pending" | "active" | "stopped" | "feedUnavailable" | "trialReady" | "trialExpired";
