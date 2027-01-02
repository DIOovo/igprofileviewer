import type { Metadata } from "next";
import { cookies } from "next/headers";
import Script from "next/script";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { locales, type Locale } from "@/i18n/config";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ClarityAnalytics from "@/components/ClarityAnalytics";
import FeedLogWidget from "@/components/FeedLogWidget";
import PlausibleClickTracker from "@/components/PlausibleClickTracker";
import ProfileMonitorTrialOffer from "@/components/ProfileMonitorTrialOffer";
import { monitorCheckoutEnabled } from "@/lib/profile/monitor-billing";
import { monitorEnabled } from "@/lib/profile/monitor-access";
import PvuvAnalytics from "@/components/PvuvAnalytics";
import { ogImage, site } from "@/lib/site";
import { INTERNAL_ANALYTICS_COOKIE } from "@/lib/analytics/internal";
import {
  isPagePublished,
  getPublishedLocalesForPage,
  extractPagePath,
} from "@/lib/i18n/published-pages";

const GA_MEASUREMENT_ID = "G-QMNV0DGB8R";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!locales.includes(locale as Locale)) notFound();

  const t = await getTranslations({ locale, namespace: "common" });

  return {
    title: t("siteName"),
    description: t("siteTagline"),
    applicationName: t("siteName"),
    openGraph: {
      type: "website",
      url: "/",
      title: t("siteName"),
      description: t("siteTagline"),
      siteName: t("siteName"),
      images: [ogImage],
      locale: locale === "pt-br" ? "pt_BR" : locale,
    },
    twitter: {
      card: "summary_large_image",
      title: t("siteName"),
      description: t("siteTagline"),
      images: [ogImage.url],
    },
    icons: {
      icon: "/favicon.ico",
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!locales.includes(locale as Locale)) notFound();

  const [messages, cookieStore] = await Promise.all([getMessages(), cookies()]);
  const analyticsExcluded = process.env.SCANINSTA_DEPLOYMENT_ENV === "preview"
    || cookieStore.get(INTERNAL_ANALYTICS_COOKIE)?.value === "1";
  return (
    <>
      <NextIntlClientProvider messages={messages}>
        <Header />

        <main className="flex-1">{children}</main>

        <Footer />

        <FeedLogWidget />
        {monitorEnabled() && monitorCheckoutEnabled() && <ProfileMonitorTrialOffer />}
        {!analyticsExcluded && <PlausibleClickTracker />}
      </NextIntlClientProvider>

      {!analyticsExcluded && (
        <>
          {/* Plausible Analytics */}
          <Script
            src="https://analytics.blurb.cam/js/pa-X_Lsx3MEAIrobHN4xDGzm.js"
            strategy="afterInteractive"
          />

          <Script id="plausible-init" strategy="afterInteractive">
            {`
                window.plausible = window.plausible || function() {
                  (plausible.q = plausible.q || []).push(arguments);
                };
                plausible.init = plausible.init || function(i) {
                  plausible.o = i || {};
                };
                plausible.init();
              `}
          </Script>

          {/* Google Analytics */}
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
            strategy="afterInteractive"
          />

          <Script id="google-analytics" strategy="afterInteractive">
            {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${GA_MEASUREMENT_ID}');
              `}
          </Script>

          {/* Umami Analytics */}
          <Script
            src="https://umami.blurb.cam/script.js"
            data-website-id="d818e323-3d2d-46ac-af18-e742483bf5e6"
            strategy="afterInteractive"
          />

          {/* PVUV Analytics */}
          <PvuvAnalytics locale={locale} release={process.env.SCANINSTA_RELEASE_SHA ?? process.env.VERCEL_GIT_COMMIT_SHA} />
          <ClarityAnalytics />
        </>
      )}
    </>
  );
}
