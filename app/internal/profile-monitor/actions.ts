"use server";

import { redirect } from "next/navigation";
import { PROFILE_MONITOR_ADMIN_PATH } from "@/lib/auth/paths";
import { createDatabaseFromEnv } from "@/lib/db";
import { requireVerifiedAdmin } from "@/lib/feedback/admin";
import { approveMonitorApplication, monitorSecret, monitorSender } from "@/lib/profile/monitor-access";
import { sendMonitorMail } from "@/lib/profile/monitor-mail";

export async function approveMonitor(form: FormData) {
  await requireVerifiedAdmin(process.env.ADMIN_EMAILS, process.env.PROFILE_MONITOR_ADMIN_EMAILS);
  const id = form.get("id");
  const db = createDatabaseFromEnv();
  const secret = monitorSecret();
  const sender = monitorSender();
  let outcome = "unavailable";

  if (typeof id === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) && db && secret && sender) {
    try {
      const mailId = await approveMonitorApplication(db, id);
      if (mailId) outcome = await sendMonitorMail(db, mailId, secret, sender) === "sent" ? "sent" : "queued";
    } catch {
      outcome = "error";
    }
  }
  redirect(`${PROFILE_MONITOR_ADMIN_PATH}?outcome=${outcome}`);
}
