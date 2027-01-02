import { NextResponse } from "next/server";
import { createDatabaseFromEnv } from "@/lib/db";
import { getMonitorAccount } from "@/lib/profile/monitor-account";
import { manageMonitor, monitorEnabled, monitorSender } from "@/lib/profile/monitor-access";
import { startRequestedMonitorTrial, monitorTrialEnabled } from "@/lib/profile/monitor-trial";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import { allowPublicForm, publicFormBody } from "@/lib/security/public-form";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";

const reply = (body: object, status: number) =>
  NextResponse.json(body, { status, headers: NO_STORE_HEADERS });

export async function POST(request: Request) {
  if (!monitorEnabled()) return reply({}, 404);
  const body = await publicFormBody(request);
  const action = body?.action;
  if (action !== "status" && action !== "bind" && action !== "stop" && action !== "startTrial") return reply({}, 400);
  if (action === "startTrial" && !monitorTrialEnabled()) return reply({}, 404);
  const username = normalizeInstagramUsername(body?.username);
  if ((action === "bind" || action === "startTrial") && !username) return reply({ state: "invalid" }, 400);
  const db = createDatabaseFromEnv();
  if (!db) return reply({}, 503);

  try {
    const account = await getMonitorAccount();
    if (account.state === "signedOut") return reply({ state: "signedOut" }, 401);
    if (account.state === "unverified") return reply({ state: "unverified" }, 403);
    if (!await allowPublicForm(request, "monitor-manage-ip", 60)
      || !await allowPublicForm(request, "monitor-manage-account", 20, account.email)) return reply({}, 429);
    if (action === "startTrial" && username) {
      if (!monitorSender()) return reply({}, 503);
      await startRequestedMonitorTrial(db, account.email, username);
    }
    const result = await manageMonitor(db, account.email, action === "startTrial" ? "status" : action, username);
    if (!result) return reply({}, 404);
    return reply(result, result.state === "conflict" ? 409 : 200);
  } catch {
    return reply({}, 503);
  }
}
