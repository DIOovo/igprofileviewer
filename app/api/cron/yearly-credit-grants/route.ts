import "server-only";

import { createDatabaseFromEnv } from "@/lib/db";
import { runYearlyGrantScheduler } from "@/lib/billing/yearly-grants";

/**
 * Internal cron endpoint that advances yearly subscriptions' monthly credit
 * grants. Protected by the CRON_SECRET environment variable via
 * `Authorization: Bearer <CRON_SECRET>`. The secret is never logged.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return new Response("Cron secret not configured", { status: 500 });
  }

  const authorization = request.headers.get("authorization");
  if (authorization !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const db = createDatabaseFromEnv();
  if (!db) {
    return new Response("Database not configured", { status: 500 });
  }

  try {
    const result = await runYearlyGrantScheduler(db);
    return Response.json(result);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    console.error("[cron:yearly-credit-grants] failed", { error: message });
    return new Response("Scheduler failed", { status: 500 });
  }
}