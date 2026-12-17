import "server-only";

import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/config";
import type { DatabaseClient } from "@/lib/db";
import { resendSender, sendResendEmail } from "@/lib/email/resend";

export function monitorWaitlistSender() {
  if (process.env.PROFILE_MONITOR_WAITLIST_ENABLED !== "true") return null;
  return resendSender(process.env.PROFILE_MONITOR_EMAIL_FROM?.trim() || process.env.GUEST_CREDITS_EMAIL_FROM);
}

export async function registerMonitorWaitlist(db: DatabaseClient, email: string, locale: Locale, username: string,
  sender: NonNullable<ReturnType<typeof monitorWaitlistSender>>,
) {
  const [registration] = await db.query<{
    confirmation_id: string;
    locale: Locale;
    confirmed: boolean;
    retry_allowed: boolean;
  }>(
    `insert into public.profile_monitor_waitlist as waitlist (email, locale, monitor_username)
     values ($1, $2, $3)
     on conflict (email) do update set monitor_username = case
       when waitlist.monitor_slot is null and waitlist.monitor_stopped_at is null
         then coalesce(waitlist.monitor_username, excluded.monitor_username)
       else waitlist.monitor_username
     end
     returning confirmation_id, locale, confirmation_sent_at is not null as confirmed,
       created_at > now() - interval '23 hours' as retry_allowed`,
    [email, locale, username],
  );
  if (!registration) throw new Error("WAITLIST_REGISTRATION_UNAVAILABLE");
  if (registration.confirmed) return "registered";
  // Keep retries inside Resend's 24-hour idempotency window.
  if (!registration.retry_allowed) return "confirmation_pending";

  try {
    const t = await getTranslations({ locale: registration.locale, namespace: "profileMonitorWaitlist" });
    await sendResendEmail(sender, {
      to: email,
      subject: t("emailSubject"),
      text: t("emailBody"),
      idempotencyKey: `scaninsta-monitor-waitlist/${registration.confirmation_id}`,
    });
    await db.query(
      `update public.profile_monitor_waitlist
       set confirmation_sent_at=now()
       where confirmation_id=$1::uuid and confirmation_sent_at is null`,
      [registration.confirmation_id],
    );
    return "registered";
  } catch {
    console.warn("[monitor-waitlist] confirmation could not be recorded");
    return "confirmation_pending";
  }
}
