import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import MonitorSetup from "./setup-form";

export const metadata = {
  title: "ScanInsta Monitoring Beta",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function MonitorSetupPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  const locale = locales.find((value): value is Locale => value === lang) ?? defaultLocale;
  const { profileMonitoring } = await getMessages({ locale });
  return (
    <NextIntlClientProvider locale={locale} messages={{ profileMonitoring }}>
      <MonitorSetup />
    </NextIntlClientProvider>
  );
}
