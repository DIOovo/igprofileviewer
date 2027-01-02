import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { redirect } from "next/navigation";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { profileMonitorSignInPath } from "@/lib/auth/paths";
import { createDatabaseFromEnv } from "@/lib/db";
import { getMonitorAccount } from "@/lib/profile/monitor-account";
import { manageMonitor, monitorEnabled } from "@/lib/profile/monitor-access";
import { monitorCheckoutEnabled } from "@/lib/profile/monitor-billing";
import { monitorTrialEnabled } from "@/lib/profile/monitor-trial";
import MonitorSetup from "./setup-form";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "ScanInsta Monitoring Beta",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function MonitorSetupPage({ searchParams }: { searchParams: Promise<{ lang?: string; checkout?: string }> }) {
  const { lang, checkout } = await searchParams;
  const locale = locales.find((value): value is Locale => value === lang) ?? defaultLocale;
  const { profileMonitoring } = await getMessages({ locale });
  if (!monitorEnabled()) return renderSetup(null, "unavailable");

  const account = await getMonitorAccount().catch(() => null);
  if (!account) return renderSetup(null, "error");
  if (account.state === "signedOut") redirect(profileMonitorSignInPath(locale));
  if (account.state === "unverified") return renderSetup(null, "unverified");

  const db = createDatabaseFromEnv();
  if (!db) return renderSetup(null, "error");
  try {
    const result = await manageMonitor(db, account.email, "status", null);
    return result && result.state !== "conflict" ? renderSetup(result) : renderSetup(null, "notApproved");
  } catch {
    return renderSetup(null, "error");
  }

  function renderSetup(result: Parameters<typeof MonitorSetup>[0]["initialResult"],
    error?: Parameters<typeof MonitorSetup>[0]["initialError"]) {
    return (
      <NextIntlClientProvider locale={locale} messages={{ profileMonitoring }}>
        <MonitorSetup initialResult={result} initialError={error} trialEnabled={monitorTrialEnabled()}
          checkoutEnabled={monitorCheckoutEnabled()} checkoutReturned={checkout === "returned"} />
      </NextIntlClientProvider>
    );
  }
}
