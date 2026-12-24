import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CircleUserRound, Images, Layers3, PlaySquare } from "lucide-react";
import HighlightsViewerTool from "@/components/HighlightsViewerTool";
import JsonLd from "@/components/JsonLd";
import TrustBar from "@/components/TrustBar";
import ComparisonTable from "@/components/ComparisonTable";
import {
  HIGHLIGHTS_EXAMPLE,
  HIGHLIGHTS_SEO_SECTION_KEYS,
  buildHighlightsFaqSchema,
} from "@/lib/highlights/content";
import { isFreeTierEnabled } from "@/lib/feature-flags";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";
import { getLocale, getTranslations } from "next-intl/server";
import { resolveCurrency } from "@/lib/currency-server";
import { formatBillingPrice } from "@/lib/currency";
import ToolNavigation from "@/components/ToolNavigation";
import { localizedPath } from "@/lib/auth/paths";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

const HIGHLIGHTS_FAQ_KEYS = ["q1", "q2", "q3", "q4", "q5", "q6", "q7"] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const [freeTierEnabled, t] = await Promise.all([
    isFreeTierEnabled(),
    getTranslations("highlightsViewer"),
  ]);
  const description = freeTierEnabled ? t("description") : t("descriptionPaid");

  return buildPageMetadata({
    locale: locale as any,
    path: "/highlights-viewer",
    title: t("title"),
    description,
  });
}

const cardClass = "rounded-2xl border border-slate-200 bg-white p-6 shadow-sm";

export default async function HighlightsViewerPage() {
  const locale = await getLocale();
  const [freeTierEnabled, t, tComparison, currency] = await Promise.all([
    isFreeTierEnabled(),
    getTranslations("highlightsViewer"),
    getTranslations("comparisonTable"),
    resolveCurrency(locale),
  ]);

  const faqItems = HIGHLIGHTS_FAQ_KEYS.map((key) => ({
    question: t(`faq.${key}` as any),
    answer: t(`faq.${key.replace("q", "a")}` as any),
  }));
  const packPrices = {
    credits1000: formatBillingPrice("credits_1000", currency),
    credits2500: formatBillingPrice("credits_2500", currency),
  };
  const seoSections = HIGHLIGHTS_SEO_SECTION_KEYS.map((key) => ({
    key,
    title: t(`seoSections.${key}.title` as any),
    body: t(`seoSections.${key}.body` as any),
    question: t(`seoSections.${key}.question` as any),
    answer: t(`seoSections.${key}.answer` as any),
  }));

  const faqSchema = buildHighlightsFaqSchema([
    ...faqItems,
    ...seoSections.map(({ question, answer }) => ({ question, answer })),
  ]);
  const canonicalUrl = `${site.url}${localizedPath(locale, "/highlights-viewer")}`;

  const webAppSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "ScanInsta Highlights Viewer",
    url: canonicalUrl,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    offers: {
      "@type": "AggregateOffer",
      lowPrice: freeTierEnabled ? "0" : "9",
      highPrice: "79",
      offerCount: freeTierEnabled ? "4" : "3",
      priceCurrency: "USD",
    },
  };

  return (
    <>
      <JsonLd data={webAppSchema} />
      <JsonLd data={faqSchema} />

      <section data-section="hero-tool" className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-indigo-50/70 to-transparent" />
        <div className="container-page relative py-12 sm:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">{t("h1")}</h1>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">{t("subtitle")}</p>
          </div>
          <div className="mt-7"><ToolNavigation active="highlights" /></div>
          <div className="mt-6"><HighlightsViewerTool currency={currency} /></div>
        </div>
      </section>

      <section data-section="trust-bar" className="border-b border-slate-200 bg-white py-5"><TrustBar /></section>

      <section data-section="example-output" className="container-page py-14" aria-labelledby="highlights-example-heading">
        <div className="mx-auto max-w-3xl">
          <h2 id="highlights-example-heading" className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("exampleHeading")}</h2>
          <article className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="mb-5 text-sm font-semibold text-slate-700">@{HIGHLIGHTS_EXAMPLE.username}</p>
            <div className="flex gap-5 overflow-x-auto pb-3">
              {HIGHLIGHTS_EXAMPLE.covers.map((highlight) => (
                <div key={highlight.title} className="w-28 shrink-0 text-center">
                  <div className="relative mx-auto h-24 w-24 overflow-hidden rounded-full border-2 border-indigo-200 bg-slate-100 p-1">
                    <div className="relative h-full w-full overflow-hidden rounded-full"><Image src={highlight.src} alt="" fill className="object-cover" /></div>
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-slate-800">{highlight.title}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 grid gap-5 border-t border-slate-100 pt-6 sm:grid-cols-[180px_1fr] sm:items-center">
              <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-slate-100"><Image src={HIGHLIGHTS_EXAMPLE.expanded.src} alt={`Public media from @${HIGHLIGHTS_EXAMPLE.username}'s ${HIGHLIGHTS_EXAMPLE.expanded.title} highlight`} fill className="object-cover" /></div>
              <div><p className="text-xs font-semibold text-indigo-600">{HIGHLIGHTS_EXAMPLE.expanded.title}</p><h3 className="mt-2 text-xl font-bold text-slate-900">{t("exampleExpandedHeading")}</h3><time dateTime={HIGHLIGHTS_EXAMPLE.expanded.publishedAt} className="mt-3 block text-sm text-slate-500">{HIGHLIGHTS_EXAMPLE.expanded.publishedLabel}</time></div>
            </div>
          </article>
          <p className="mt-4 text-center text-sm text-slate-500">{t("exampleCaption")}</p>
        </div>
      </section>

      <section data-section="how-it-works" id="how-it-works" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("howItWorksHeading")}</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[t("howItWorksStep1"), t("howItWorksStep2"), t("howItWorksStep3")].map((title, index) => <div key={title} className={cardClass}><div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">{index + 1}</div><h3 className="font-semibold text-slate-900">{title}</h3></div>)}
        </div>
      </section>

      <section data-section="feature-cards" id="features" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("featureCardsHeading")}</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {[
            [Layers3, t("feature1Title"), t("feature1Desc")],
            [Images, t("feature2Title"), t("feature2Desc")],
            [PlaySquare, t("feature3Title"), t("feature3Desc")],
            [CircleUserRound, t("feature4Title"), t("feature4Desc")],
          ].map(([Icon, title, text]) => { const CardIcon = Icon as typeof Images; return <div key={String(title)} className={cardClass}><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><CardIcon className="h-5 w-5" aria-hidden="true" /></div><h3 className="font-semibold text-slate-900">{String(title)}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{String(text)}</p></div>; })}
        </div>
      </section>

      <section data-section="visible-fields" className="container-page py-14">
        <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("visibleFieldsHeading")}</h2>
          <p className="mt-4 leading-relaxed text-slate-600">{t("visibleFieldsBody1")}</p>
          <p className="mt-4 leading-relaxed text-slate-600">{t("visibleFieldsBody2")}</p>
          {locale === "en" ? (
            <p className="mt-4 leading-relaxed text-slate-600">
              To compare a public account&apos;s follower lists over time, use the{" "}
              <a
                href="https://igfollowerexporter.com/follower-tracker?utm_source=scaninsta&utm_medium=referral"
                className="font-semibold text-indigo-600 hover:underline"
              >
                Instagram follower tracker
              </a>.
            </p>
          ) : null}
          {locale === "en" ? (
            <p className="mt-4 leading-relaxed text-slate-600">
              To{" "}
              <Link href="/tagged-viewer" className="font-semibold text-indigo-600 hover:underline">view tagged photos</Link> from other publishers, enter a public username in the Tagged Viewer.
            </p>
          ) : null}
        </div>
      </section>

      <section data-section="how-highlights-work" className="container-page py-14">
        <article className="mx-auto max-w-3xl">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("howHighlightsWorkHeading")}</h2>
          <div className="mt-5 space-y-4 leading-8 text-slate-600">
            <p>{t("howHighlightsWorkBody1")}</p>
            <p>{t("howHighlightsWorkBody2")}</p>
            <p>{t("howHighlightsWorkBody3")}{" "}{t("instapvBefore")}<Link href={localizedPath(locale, "/instapv-alternative")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("instapvLink")}</Link>{t("instapvAfter")}</p>
          </div>
        </article>
      </section>

      <section data-section="highlight-guides" className="container-page py-14">
        <div className="mx-auto max-w-3xl space-y-12">
          {seoSections.map((section) => (
            <article key={section.key}>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{section.title}</h2>
              <p className="mt-4 leading-8 text-slate-600">{section.body}</p>
              <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="font-semibold text-slate-900">Q: {section.question}</p>
                <p className="mt-2 text-sm leading-7 text-slate-600">A: {section.answer}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section data-section="related-lookups" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("relatedLookupsHeading")}</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <article className={cardClass}><h3 className="text-lg font-semibold text-slate-900">{t("related1Title")}</h3><p className="mt-3 text-sm leading-7 text-slate-600">{t("related1Desc")}</p></article>
          <article className={cardClass}><h3 className="text-lg font-semibold text-slate-900">{t("related2Title")}</h3><p className="mt-3 text-sm leading-7 text-slate-600">{t("related2DescBefore")} <Link href={localizedPath(locale, "/")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("related2Link")}</Link>{t("related2DescAfter")}</p></article>
        </div>
      </section>

      <section data-section="use-cases" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("useCasesHeading")}</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2">{[
          t("useCase1"), t("useCase2"), t("useCase3"), t("useCase4"),
        ].map((title) => <article key={title} className={cardClass}><h3 className="font-semibold text-slate-900">{title}</h3></article>)}</div>
      </section>

      <section data-section="viewer-comparison" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("comparisonHeading")}</h2>
        <div className="mx-auto mt-8 max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><table className="w-full text-left"><thead><tr className="border-b border-slate-200"><th className="p-4 text-sm font-semibold text-slate-500">{tComparison("toolColumn")}</th><th className="p-4 text-sm font-semibold text-slate-500">{tComparison("bestForColumn")}</th></tr></thead><tbody>{[
          [t("comparisonTool1"), t("comparisonBest1")], [t("comparisonTool2"), t("comparisonBest2")], [t("comparisonTool3"), t("comparisonBest3")],
        ].map((row) => <tr key={row[0]} className="border-b border-slate-100 last:border-0"><td className="p-4 font-semibold text-slate-900">{row[0]}</td><td className="p-4 text-sm text-slate-600">{row[1]}</td></tr>)}</tbody></table></div>
        <div className="mt-6 flex flex-wrap justify-center gap-5 text-sm">
          <Link href={localizedPath(locale, "/")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("comparisonLink1")}</Link>
          <Link href={localizedPath(locale, "/post-viewer")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("comparisonLink2")}</Link>
        </div>
      </section>

      <ComparisonTable
        dataSection="app-comparison"
        title={t("appComparisonHeading")}
        description={null}
      />

      <section data-section="pricing" className="container-page py-14"><div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm"><h2 className="text-2xl font-bold tracking-tight text-slate-900">{freeTierEnabled ? t("pricingHeadingFree") : t("pricingHeadingPaid")}</h2><p className="mt-3 text-slate-600">{t("pricingBody", packPrices)}</p><div className="mt-4"><Link href={localizedPath(locale, "/pricing")} className="inline-flex font-semibold text-indigo-600 hover:text-indigo-700">{t("pricingLink")}</Link></div></div></section>

      <section className="container-page pb-6 text-center"><p className="text-sm text-slate-600">{t("storiesText")} <Link href={localizedPath(locale, "/anonymous-story-viewer")} className="inline-flex font-semibold text-indigo-600 hover:text-indigo-700">{t("storiesLink")}</Link></p></section>

      <section data-section="faq" id="faq" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("faqHeading")}</h2>
        <div className="mx-auto mt-10 max-w-3xl space-y-3">{faqItems.map((item) => <details key={item.question} className="rounded-xl border border-slate-200 bg-white shadow-sm"><summary className="cursor-pointer px-5 py-4 font-semibold text-slate-900">{item.question}</summary><p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{item.answer}</p></details>)}</div>
        <p className="mt-8 text-center text-sm text-slate-600"><Link href={localizedPath(locale, "/guides")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("faqGuidesLink")}</Link></p>
      </section>

      <section data-section="bottom-cta" className="container-page py-14"><div className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-14 text-center"><h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{freeTierEnabled ? t("bottomCtaHeadingFree") : t("bottomCtaHeadingPaid")}</h2><p className="mt-3 text-sm text-indigo-100">{freeTierEnabled ? t("bottomCtaSubheadingFree") : t("bottomCtaSubheadingPaid")}</p><div className="mt-7 flex flex-wrap justify-center gap-4"><a href="#highlights-search" className="rounded-xl bg-white px-7 py-3 font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50">{t("bottomCtaButton")}</a><Link href={localizedPath(locale, "/pricing")} className="rounded-xl border border-white/30 px-7 py-3 font-semibold text-white hover:bg-white/10">{t("bottomCtaPricingLink")}</Link></div></div></section>
    </>
  );
}
