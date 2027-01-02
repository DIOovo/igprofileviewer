import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import HeroSearch from "@/components/HeroSearch";
import { monitorTrialEnabled } from "@/lib/profile/monitor-trial";
import { monitorWaitlistSender } from "@/lib/profile/monitor-waitlist";
import TrustBar from "@/components/TrustBar";
import AdSlot from "@/components/AdSlot";
import HowItWorks from "@/components/HowItWorks";
import FeatureCards from "@/components/FeatureCards";
import UseCases from "@/components/UseCases";
import ComparisonTable from "@/components/ComparisonTable";
import WhyChooseUs from "@/components/WhyChooseUs";
import ContentSections from "@/components/ContentSections";
import FAQ from "@/components/FAQ";
import BottomCTA from "@/components/BottomCTA";
import ProfileExample from "@/components/ProfileExample";
import ToolNavigation from "@/components/ToolNavigation";
import { site, ogImage } from "@/lib/site";
import { isAdEnabled } from "@/lib/ads";
import { isFreeTierEnabled } from "@/lib/feature-flags";
import { getFilteredFaqKeys } from "@/lib/faq";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";
import { resolveCurrency } from "@/lib/currency-server";
import { getTranslations, getLocale } from "next-intl/server";
import { localizedPath } from "@/lib/auth/paths";
import { isPagePublished } from "@/lib/i18n/published-pages";
import type { Locale } from "@/i18n/config";

const RELATED_TOOL_LINKS = [
  { path: "/anonymous-story-viewer", label: "anonymousStoryViewerLink" },
  { path: "/comment-viewer", label: "commentViewerLink" },
  { path: "/post-viewer", label: "postViewerLink" },
] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const [freeTierEnabled, t] = await Promise.all([
    isFreeTierEnabled(),
    getTranslations("home"),
  ]);
  const description = freeTierEnabled ? t("description") : t("descriptionPaid");

  return buildPageMetadata({
    locale: locale as any,
    path: "/",
    title: t("title"),
    description,
    openGraph: {
      images: [ogImage],
    },
    twitter: {
      images: [ogImage.url],
    },
  });
}

export const dynamic = "force-dynamic";
export const revalidate = 86_400;

function buildOrganizationSchema(freeTierEnabled: boolean, description: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: site.name,
    url: site.url,
    description,
  };
}

function buildWebsiteSchema(freeTierEnabled: boolean, description: string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: site.name,
    url: site.url,
    description,
  };
}

function buildWebApplicationSchema(freeTierEnabled: boolean, description: string, t: (key: string) => string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: site.name,
    url: site.url,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    browserRequirements: t("browserRequirements"),
    description,
    offers: freeTierEnabled
      ? {
          "@type": "AggregateOffer",
          lowPrice: "0",
          highPrice: "79",
          priceCurrency: "USD",
          offerCount: "4",
        }
      : {
          "@type": "AggregateOffer",
          lowPrice: "9",
          highPrice: "79",
          priceCurrency: "USD",
          offerCount: "3",
        },
    featureList: [
      t("feature1"),
      t("feature2"),
      t("feature3"),
      t("feature4"),
      t("feature5"),
      t("feature6"),
    ],
  };
}

function buildFaqPageSchema(items: ReadonlyArray<{ question: string; answer: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export default async function HomePage() {
  const locale = await getLocale();
  const [adsEnabled, freeTierEnabled, tHome, tFaq, currency] = await Promise.all([
    Promise.resolve(isAdEnabled()),
    isFreeTierEnabled(),
    getTranslations("home"),
    getTranslations("faq"),
    resolveCurrency(locale),
  ]);

  const description = freeTierEnabled ? tHome("description") : tHome("descriptionPaid");

  const faqItems = getFilteredFaqKeys(freeTierEnabled).map((key) => ({
    question: tFaq(key.q),
    answer: tFaq(key.a),
  }));

  const tJsonLd = await getTranslations("jsonLd");
  const relatedTools = RELATED_TOOL_LINKS.filter(({ path }) =>
    (locale !== "en" || path === "/comment-viewer") && isPagePublished(locale as Locale, path),
  );

  return (
    <>
      <JsonLd
        data={[
          buildOrganizationSchema(freeTierEnabled, description),
          buildWebsiteSchema(freeTierEnabled, description),
          buildWebApplicationSchema(freeTierEnabled, description, tJsonLd),
          buildFaqPageSchema(faqItems),
        ]}
      />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-indigo-50/70 to-transparent" />
        <div className="container-page relative py-14 sm:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              {tHome("h1")}
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">
              {tHome("tagline")}
            </p>
            <p className="mt-2 text-sm text-slate-600">{tHome("freeLookupSignIn")}</p>
          </div>

          <div className="mt-7 md:hidden">
            <ToolNavigation active="profile" />
          </div>

          <div className="mt-6 sm:mt-8">
            <HeroSearch
              profileLookupEnabled={process.env.PROFILE_LOOKUP_ENABLED === "true"}
              googleSignInEnabled={process.env.GOOGLE_SIGN_IN_ENABLED === "true"}
              currency={currency}
              monitorWaitlistEnabled={Boolean(monitorWaitlistSender())}
              monitorTrialEnabled={monitorTrialEnabled()}
            />
          </div>

          <div className="mt-5">
            <TrustBar />
          </div>

          {adsEnabled ? (
            <div className="mt-10">
              <AdSlot variant="leaderboard" />
            </div>
          ) : null}
        </div>
      </section>

      <section className="container-page py-14" aria-labelledby="profile-example-heading">
        <div className="mx-auto max-w-3xl">
          <h2 id="profile-example-heading" className="mb-8 text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {tHome("seeWhatYouGet")}
          </h2>
          <ProfileExample />
          {isPagePublished(locale as Locale, "/highlights-viewer") ? (
            <p className="mt-6 text-center text-sm text-slate-600">
              {tHome("exploringSavedStories")}
              {locale === "en" ? " You can " : " "}
              <Link
                href={localizedPath(locale, "/highlights-viewer")}
                className="font-semibold text-indigo-600 hover:text-indigo-700"
              >
                {tHome("highlightsViewerLink")}
              </Link>
              {locale === "en" ? " by entering a public username." : null}
            </p>
          ) : null}
        </div>
      </section>

      <HowItWorks />
      <FeatureCards freeTierEnabled={freeTierEnabled} />
      {relatedTools.length > 0 ? (
        <section className="container-page pb-12" aria-labelledby="related-tools-heading">
          <div className="mx-auto max-w-3xl">
            <h2 id="related-tools-heading" className="text-xl font-bold text-slate-900 sm:text-2xl">
              {tHome("relatedToolsHeading")}
            </h2>
            {locale === "en" ? (
              <>
                <p className="mt-4 leading-relaxed text-slate-600">
                  {tHome("commentViewerDescription")}{" "}
                  <Link href="/comment-viewer" className="font-semibold text-indigo-600 hover:underline">
                    {tHome("commentViewerDescriptionLink")}
                  </Link>.
                </p>
                <p className="mt-4 leading-relaxed text-slate-600">
                  Need the follower list itself? Use the{" "}
                  <a
                    href="https://igfollowerexporter.com/?utm_source=scaninsta&amp;utm_medium=referral&amp;utm_campaign=tools"
                    className="font-semibold text-indigo-600 hover:underline"
                  >
                    instagram follower export tool
                  </a>{" "}
                  to export a public account&apos;s followers as a CSV file.
                </p>
              </>
            ) : (
              <ul className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {relatedTools.map(({ path, label }) => (
                  <li key={path}>
                    <Link href={localizedPath(locale, path)} className="font-semibold text-indigo-600 hover:underline">
                      {tHome(label)}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : null}
      <UseCases />
      <ComparisonTable freeTierEnabled={freeTierEnabled} />

      {adsEnabled ? (
        <section className="container-page py-14">
          <AdSlot variant="rectangle" />
        </section>
      ) : null}

      <WhyChooseUs freeTierEnabled={freeTierEnabled} />
      <ContentSections />
      <FAQ freeTierEnabled={freeTierEnabled} />
      <BottomCTA freeTierEnabled={freeTierEnabled} />
    </>
  );
}
