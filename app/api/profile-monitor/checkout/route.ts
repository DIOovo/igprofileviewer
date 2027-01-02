import { NextResponse } from "next/server";
import { locales, type Locale } from "@/i18n/config";
import { createDatabaseFromEnv } from "@/lib/db";
import { getMonitorAccount } from "@/lib/profile/monitor-account";
import { monitorEnabled } from "@/lib/profile/monitor-access";
import { monitorCheckoutEnabled, startMonitorCheckout } from "@/lib/profile/monitor-billing";
import { allowPublicForm, publicFormBody } from "@/lib/security/public-form";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";

function reply(body: object, status: number) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

export async function POST(request: Request) {
  if (!monitorEnabled() || !monitorCheckoutEnabled()) return reply({}, 404);
  const body = await publicFormBody(request);
  if (!body) return reply({}, 400);
  const locale = locales.find((candidate): candidate is Locale => candidate === body.locale) ?? "en";
  try {
    const account = await getMonitorAccount();
    if (account.state === "signedOut") return reply({ state: "signedOut" }, 401);
    if (account.state === "unverified") return reply({ state: "unverified" }, 403);
    if (!await allowPublicForm(request, "monitor-checkout-ip", 30)
      || !await allowPublicForm(request, "monitor-checkout-account", 8, account.email)) return reply({}, 429);
    const db = createDatabaseFromEnv();
    if (!db) return reply({}, 503);
    const result = await startMonitorCheckout(db, account.email, locale);
    const status = result.state === "ineligible" ? 403
      : result.state === "unavailable" ? 503 : result.state === "pending" ? 409 : 200;
    return reply(result, status);
  } catch {
    console.error("[profile-monitor] Waffo checkout failed");
    return reply({}, 503);
  }
}
