import "server-only";

import type { DatabaseClient } from "@/lib/db";
import { fetchMonitorFeed, measureMonitorChanges } from "./monitor-feed";
import { sendMonitorMail } from "./monitor-mail";
import { MONITOR_HAS_ACCESS } from "./monitor-trial";

interface Subscription extends Record<string, unknown> {
  confirmation_id: string;
  monitor_username: string;
  monitor_account_id: string | null;
  monitor_watermark: string | null;
}

async function checkProfile(db: DatabaseClient, username: string, subscriptions: Subscription[], now: Date, apiKey: string) {
  const day = now.toISOString().slice(0, 10);
  const claim = await db.query(
    `insert into public.profile_monitor_checks as checks (username, checked_day)
     select $1::text, $2::date
     where exists (
       select 1 from public.profile_monitor_waitlist w
       where w.monitor_username = $1 and w.monitor_stopped_at is null and ${MONITOR_HAS_ACCESS}
     )
     on conflict (username) do update set checked_day = excluded.checked_day, available = null
     where checks.checked_day < excluded.checked_day
     returning username`, [username, day],
  );
  if (!claim.length) return "skip";

  const feed = await fetchMonitorFeed(username, now, apiKey).catch(() => null);
  await db.query(
    "update public.profile_monitor_checks set available = $3, account_id = $4 where username = $1 and checked_day = $2",
    [username, day, feed !== null, feed?.accountId ?? null],
  );
  if (!feed) return "unavailable";

  for (const sub of subscriptions) {
    // A recycled handle must not silently switch the Instagram account being monitored.
    if (sub.monitor_account_id && feed.accountId !== sub.monitor_account_id) continue;
    const { watermark, links } = measureMonitorChanges(feed, sub.monitor_watermark, now);
    await db.query(
      `with advanced as (
         update public.profile_monitor_waitlist w
         set monitor_account_id = $3, monitor_watermark = $5
         where confirmation_id = $1 and monitor_username = $2 and ${MONITOR_HAS_ACCESS}
           and monitor_stopped_at is null and monitor_watermark is not distinct from $4::timestamptz
         returning confirmation_id
       )
       insert into public.profile_monitor_mail (application_id, kind, checked_day, links)
       select confirmation_id, 'updates', $6, $7 from advanced where cardinality($7::text[]) > 0
       on conflict do nothing`,
      [sub.confirmation_id, username, feed.accountId, sub.monitor_watermark, watermark, day, links],
    );
  }
  return "checked";
}

export async function runProfileMonitor(
  db: DatabaseClient,
  options: { apiKey: string; sender: Parameters<typeof sendMonitorMail>[2]; now: Date },
) {
  const subscriptions = await db.query<Subscription>(
    `select confirmation_id, monitor_username, monitor_account_id, monitor_watermark::text as monitor_watermark
     from public.profile_monitor_waitlist w where monitor_stopped_at is null and monitor_username is not null
       and ${MONITOR_HAS_ACCESS} order by monitor_slot nulls last, w.confirmation_id`,
  );
  const targets = new Map<string, Subscription[]>();
  for (const sub of subscriptions) {
    const group = targets.get(sub.monitor_username) ?? [];
    group.push(sub);
    targets.set(sub.monitor_username, group);
  }

  const result = { checked: 0, skipped: 0, unavailable: 0, mailSent: 0, mailFailed: 0 };
  const groups = [...targets.entries()];
  for (let offset = 0; offset < groups.length; offset += 4) {
    const statuses = await Promise.allSettled(groups.slice(offset, offset + 4).map(
      ([username, group]) => checkProfile(db, username, group, options.now, options.apiKey),
    ));
    for (const status of statuses) {
      if (status.status === "rejected" || status.value === "unavailable") result.unavailable++;
      else if (status.value === "checked") result.checked++;
      else result.skipped++;
    }
  }

  const pending = await db.query<{ id: string }>(
    `select m.id from public.profile_monitor_mail m join public.profile_monitor_waitlist w
       on w.confirmation_id = m.application_id
     where m.sent_at is null and w.monitor_stopped_at is null
       and ${MONITOR_HAS_ACCESS}
       and (m.lease_until is null or m.lease_until <= now())
       and (m.first_attempt_at is null or m.first_attempt_at > now() - interval '23 hours')
     order by m.checked_day, m.id limit 40`,
  );
  for (let offset = 0; offset < pending.length; offset += 4) {
    const deliveries = await Promise.allSettled(pending.slice(offset, offset + 4).map(
      (mail) => sendMonitorMail(db, mail.id, options.sender),
    ));
    for (const delivery of deliveries) {
      if (delivery.status === "rejected" || delivery.value === "failed") result.mailFailed++;
      else if (delivery.value === "sent") result.mailSent++;
    }
    if (offset + 4 < pending.length) await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  return result;
}
