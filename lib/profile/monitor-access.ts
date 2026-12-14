import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import type { DatabaseClient } from "@/lib/db";
import { resendSender } from "@/lib/email/resend";
import { site } from "@/lib/site";

const uuid = "[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}";
const tokenFormat = new RegExp(`^(${uuid})\\.([a-zA-Z0-9_-]{43})$`);

export function monitorSecret() {
  const secret = process.env.PROFILE_MONITOR_SIGNING_SECRET?.trim();
  return process.env.PROFILE_MONITOR_ENABLED === "true" && secret && secret.length >= 32 ? secret : null;
}

export function monitorSender() {
  return resendSender(process.env.PROFILE_MONITOR_EMAIL_FROM?.trim() || process.env.GUEST_CREDITS_EMAIL_FROM);
}

function sign(id: string, secret: string) {
  return createHmac("sha256", secret).update(`profile-monitor/v1/${id}`).digest("base64url");
}

export function monitorManagementUrl(id: string, locale: string, secret: string) {
  const url = new URL("/internal/profile-monitor/setup", site.url);
  url.searchParams.set("lang", locale);
  url.hash = `${id}.${sign(id, secret)}`;
  return url.toString();
}

export function verifyMonitorToken(value: unknown, secret: string) {
  const match = typeof value === "string" ? tokenFormat.exec(value) : null;
  if (!match) return null;
  const [, id, signature] = match;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(sign(id, secret))) ? id : null;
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
       returning confirmation_id, monitor_slot
     )
     insert into public.profile_monitor_mail (application_id, kind)
     select confirmation_id, 'invite' from approved where monitor_slot is not null
     on conflict do nothing returning id`, [id],
  );
  return mail?.id ?? null;
}

export async function manageMonitor(db: DatabaseClient, id: string, action: "status" | "bind" | "stop", username: string | null) {
  if (action === "bind") {
    await db.query(
      `update public.profile_monitor_waitlist set monitor_username = $2
       where confirmation_id = $1 and monitor_slot is not null
         and monitor_stopped_at is null and monitor_username is null`, [id, username],
    );
  }
  if (action === "stop") {
    await db.query(
      `update public.profile_monitor_waitlist set monitor_slot = null, monitor_stopped_at = now()
       where confirmation_id = $1 and monitor_slot is not null and monitor_stopped_at is null`, [id],
    );
  }
  const [row] = await db.query<{ monitor_username: string | null; state: "ready" | "pending" | "active" | "stopped" | "feedUnavailable" }>(
    `select monitor_username, case
       when monitor_stopped_at is not null then 'stopped'
       when monitor_username is null then 'ready'
       when checks.available = false or (checks.available = true and w.monitor_account_id is not null and w.monitor_account_id is distinct from checks.account_id) then 'feedUnavailable'
       when monitor_watermark is null then 'pending'
       else 'active'
     end as state
     from public.profile_monitor_waitlist w
     left join public.profile_monitor_checks checks on checks.username = w.monitor_username
     where confirmation_id = $1 and (monitor_slot is not null or monitor_stopped_at is not null)`, [id],
  );
  if (action === "bind" && row?.monitor_username && row.monitor_username !== username) return { state: "conflict" } as const;
  return row ? { state: row.state, username: row.monitor_username } : null;
}
