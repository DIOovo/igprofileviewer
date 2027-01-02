import { NextResponse } from "next/server";
import { locales, type Locale } from "@/i18n/config";
import { createDatabaseFromEnv } from "@/lib/db";
import { monitorTrialEnabled, requestMonitorTrial } from "@/lib/profile/monitor-trial";
import { monitorWaitlistSender, registerMonitorWaitlist } from "@/lib/profile/monitor-waitlist";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import { allowPublicForm, normalizedEmail, publicFormBody } from "@/lib/security/public-form";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";

function reply(status: string, code: number) {
  return NextResponse.json({ status }, { status: code, headers: NO_STORE_HEADERS });
}

export async function POST(request: Request) {
  if (process.env.PROFILE_MONITOR_WAITLIST_ENABLED !== "true") return reply("unavailable", 404);
  const sender = monitorWaitlistSender();
  const trial = monitorTrialEnabled();
  if (!sender) return reply("unavailable", 503);
  const body = await publicFormBody(request);
  const email = normalizedEmail(body?.email);
  const username = normalizeInstagramUsername(body?.username);
  if (!email || !username || body?.consent !== true) return reply("invalid", 400);
  const locale = typeof body.locale === "string" && locales.includes(body.locale as Locale) ? body.locale as Locale : "en";
  try {
    const db = createDatabaseFromEnv();
    if (!db) return reply("unavailable", 503);
    if (!await allowPublicForm(request, "monitor-waitlist", 6)
      || !await allowPublicForm(request, "monitor-waitlist-email", 3, email)
      || !await allowPublicForm(request, "monitor-waitlist-global", 30, "global")) return reply("rate_limited", 429);
    if (trial) {
      if (!await requestMonitorTrial(db, email, locale, username)) return reply("trial_capacity", 429);
      // Avoid disclosing whether an address already belongs to another monitor.
      return reply("trial_received", 200);
    }
    const status = await registerMonitorWaitlist(db, email, locale, username, sender);
    return reply(status, status === "registered" ? 200 : 202);
  } catch {
    return reply("unavailable", 503);
  }
}
