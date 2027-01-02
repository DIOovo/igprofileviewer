import "server-only";

import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/config";
import type { DatabaseClient } from "@/lib/db";
import { sendResendEmail } from "@/lib/email/resend";
import { profileMonitorSetupPath } from "@/lib/auth/paths";
import { site } from "@/lib/site";
import type { monitorSender } from "./monitor-access";
import { MONITOR_HAS_ACCESS } from "./monitor-trial";

type Sender = NonNullable<ReturnType<typeof monitorSender>>;

async function sendWithRetry(sender: Sender, message: Parameters<typeof sendResendEmail>[1]) {
  try {
    await sendResendEmail(sender, message);
  } catch (cause) {
    const transient = cause instanceof TypeError || (cause instanceof Error
      && (cause.name === "TimeoutError" || cause.name === "AbortError" || /^RESEND_REJECTED_(429|5[0-9]{2})$/.test(cause.message)));
    if (!transient) throw cause;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    await sendResendEmail(sender, message);
  }
}

export async function sendMonitorMail(db: DatabaseClient, id: string, sender: Sender) {
  const [mail] = await db.query<{
    email: string;
    locale: Locale;
    monitor_username: string | null;
    kind: "invite" | "updates";
    links: string[];
  }>(
    `update public.profile_monitor_mail m
     set first_attempt_at = coalesce(m.first_attempt_at, now()), lease_until = now() + interval '1 minute'
     from public.profile_monitor_waitlist w
     where m.id = $1 and w.confirmation_id = m.application_id
       and w.monitor_stopped_at is null and m.sent_at is null
       and ${MONITOR_HAS_ACCESS}
       and (m.lease_until is null or m.lease_until <= now())
       and (m.first_attempt_at is null or m.first_attempt_at > now() - interval '23 hours')
     returning w.email, w.locale, w.monitor_username, m.kind, m.links`, [id],
  );
  if (!mail) return "skip";

  try {
    const t = await getTranslations({ locale: mail.locale, namespace: "profileMonitoring" });
    const url = new URL(profileMonitorSetupPath(mail.locale), site.url).toString();
    const username = mail.monitor_username ?? "";
    // An approval that already had a target carries its profile link in the outbox.
    const paragraphs = mail.kind === "invite"
      ? [mail.links.length ? t("inviteBodyScheduled", { username }) : t("inviteBody"), ...mail.links, url]
      : [t("updateBody", { username }), mail.links.join("\n"), t("stopEmail"), url];
    await sendWithRetry(sender, {
      to: mail.email,
      subject: mail.kind === "invite" ? t("inviteSubject") : t("updateSubject", { username }),
      text: paragraphs.join("\n\n"),
      idempotencyKey: `scaninsta-profile-monitor/${id}`,
    });
    await db.query("update public.profile_monitor_mail set sent_at = now() where id = $1 and sent_at is null", [id]);
    return "sent";
  } catch {
    console.warn("[profile-monitor] Could not confirm email delivery");
    return "failed";
  }
}
