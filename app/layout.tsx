import "./globals.css";
import { getLocale } from "next-intl/server";
import { defaultLocale, localeLangTags, locales, type Locale } from "@/i18n/config";

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const requestedLocale = await getLocale();
  const locale = locales.includes(requestedLocale as Locale)
    ? requestedLocale as Locale
    : defaultLocale;

  return (
    <html lang={localeLangTags[locale]}>
      <body className="flex min-h-screen flex-col" data-clarity-mask="true">{children}</body>
    </html>
  );
}
