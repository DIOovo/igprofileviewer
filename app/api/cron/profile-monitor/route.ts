import "server-only";

import { createDatabaseFromEnv } from "@/lib/db";
import { monitorSecret, monitorSender } from "@/lib/profile/monitor-access";
import { runProfileMonitor } from "@/lib/profile/monitor-scheduler";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";

export const maxDuration = 300;

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return new Response(null, { status: 401, headers: NO_STORE_HEADERS });
  }
  if (process.env.PROFILE_MONITOR_ENABLED !== "true") {
    return Response.json({ disabled: true }, { headers: NO_STORE_HEADERS });
  }

  const db = createDatabaseFromEnv();
  const sender = monitorSender();
  const secret = monitorSecret();
  const apiKey = process.env.SOCIALCRAWL_API_KEY?.trim();
  if (!db || !sender || !secret || !apiKey) {
    return new Response("Profile monitoring not configured", { status: 503, headers: NO_STORE_HEADERS });
  }

  try {
    const result = await runProfileMonitor(db, { apiKey, secret, sender, now: new Date() });
    console.info("[profile-monitor] Daily run", result);
    return Response.json(result, { headers: NO_STORE_HEADERS });
  } catch {
    console.error("[profile-monitor] Daily run failed");
    return new Response("Scheduler failed", { status: 500, headers: NO_STORE_HEADERS });
  }
}
