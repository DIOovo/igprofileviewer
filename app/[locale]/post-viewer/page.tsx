import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BarChart3, Captions, ImageIcon, ShieldCheck } from "lucide-react";
import JsonLd from "@/components/JsonLd";
import ComparisonTable from "@/components/ComparisonTable";
import PostViewerTool from "@/components/PostViewerTool";
import TrustBar from "@/components/TrustBar";
import { isFreeTierEnabled } from "@/lib/feature-flags";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";
import { getLocale, getTranslations } from "next-intl/server";
import { resolveCurrency } from "@/lib/currency-server";
import { formatBillingPrice } from "@/lib/currency";
import ToolNavigation from "@/components/ToolNavigation";
import { localizedPath } from "@/lib/auth/paths";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

const POST_VIEWER_FREE_TIER_FAQ_KEYS = new Set(["q7"]);
const POST_VIEWER_FAQ_KEYS = ["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"] as const;

function getFilteredFaqKeys(freeTierEnabled: boolean) {
  return POST_VIEWER_FAQ_KEYS.filter((key) => freeTierEnabled || !POST_VIEWER_FREE_TIER_FAQ_KEYS.has(key));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const [freeTierEnabled, t] = await Promise.all([
    isFreeTierEnabled(),
    getTranslations("postViewer"),
  ]);
  const description = freeTierEnabled ? t("description") : t("descriptionPaid");

  return buildPageMetadata({
    locale: locale as any,
    path: "/post-viewer",
    title: t("title"),
    description,
  });
}

const cardClass = "rounded-2xl border border-slate-200 bg-white p-6 shadow-sm";

export default async function PostViewerPage() {
  const locale = await getLocale();
  const [freeTierEnabled, t, tComparison, currency] = await Promise.all([
    isFreeTierEnabled(),
    getTranslations("postViewer"),
    getTranslations("comparisonTable"),
    resolveCurrency(locale),
  ]);

  const filteredFaqKeys = getFilteredFaqKeys(freeTierEnabled);
  const packPrices = {
    credits1000: formatBillingPrice("credits_1000", currency),
    credits2500: formatBillingPrice("credits_2500", currency),
  };
  const faqItems = filteredFaqKeys.map((key) => ({
    key,
    question: t(`faq.${key}` as any),
    answer: t(`faq.${key.replace("q", "a")}` as any),
  }));

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
  const canonicalUrl = `${site.url}${localizedPath(locale, "/post-viewer")}`;

  const webAppSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "ScanInsta Post Viewer",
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
          <div className="mt-7"><ToolNavigation active="post" /></div>
          <div className="mt-6"><PostViewerTool currency={currency} /></div>
        </div>
      </section>

      <section data-section="trust-bar" className="border-b border-slate-200 bg-white py-5"><TrustBar /></section>

      <section data-section="example-output" className="container-page py-14" aria-labelledby="post-example-heading">
        <div className="mx-auto max-w-3xl">
          <h2 id="post-example-heading" className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("exampleHeading")}</h2>
          <article className="mx-auto mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <div className="relative aspect-square bg-slate-100"><Image src="/post-viewer-nasa-example.jpg" alt="NASA public Instagram Reel example" fill priority className="object-cover" /></div>
            <div className="p-6">
              <div className="flex items-center justify-between gap-3"><p className="font-semibold text-slate-900">@nasa</p><time dateTime="2026-08-14T20:01:26.000Z" className="text-sm text-slate-500">Aug 14, 2026</time></div>
              <p className="mt-4 line-clamp-6 text-sm leading-relaxed text-slate-600">America&apos;s newest and most exciting aerospace technology expo and air show is landing at @NASAKennedy in Florida on Nov. 7–8. In honor of America&apos;s 250th anniversary, NASA and external collaborators are hosting MAX POWER.</p>
              <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4"><div><dt className="text-xs uppercase tracking-wide text-slate-400">Likes</dt><dd className="mt-1 font-semibold text-slate-900">99,993</dd></div><div><dt className="text-xs uppercase tracking-wide text-slate-400">Comments</dt><dd className="mt-1 font-semibold text-slate-900">1,070</dd></div></dl>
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
            [ImageIcon, t("feature1Title"), t("feature1Desc")],
            [Captions, t("feature2Title"), t("feature2Desc")],
            [BarChart3, t("feature3Title"), t("feature3Desc")],
            [ShieldCheck, t("feature4Title"), t("feature4Desc")],
          ].map(([Icon, title, text]) => { const CardIcon = Icon as typeof ImageIcon; return <div key={String(title)} className={cardClass}><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><CardIcon className="h-5 w-5" aria-hidden="true" /></div><h3 className="font-semibold text-slate-900">{String(title)}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{String(text)}</p></div>; })}
        </div>
      </section>

      <section data-section="visible-fields" className="container-page py-14">
        <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("visibleFieldsHeading")}</h2>
          <p className="mt-4 leading-relaxed text-slate-600">{t("visibleFieldsBody1")}</p>
          <p className="mt-4 text-sm text-slate-600">{t("visibleFieldsBody2")} <Link href={localizedPath(locale, "/")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("viewProfileLink")}</Link></p>
          <p className="mt-4 text-sm text-slate-600">{t("instapvBefore")}<Link href={localizedPath(locale, "/instapv-alternative")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("instapvLink")}</Link>{t("instapvAfter")}</p>
          {locale === "en" ? (
            <p className="mt-4 leading-relaxed text-slate-600">
              To find public posts from other publishers that tag an account, use the{" "}
              <Link href="/tagged-viewer" className="font-semibold text-indigo-600 hover:underline">instagram tagged viewer</Link>.
            </p>
          ) : null}
        </div>
      </section>

      <section data-section="reels-likes-comments" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("reelsHeading")}</h2>
        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          <article className={cardClass}><h3 className="font-semibold text-slate-900">{t("reelsTitle")}</h3><p className="mt-3 text-sm leading-7 text-slate-600">{t("reelsDesc")}</p></article>
          <article className={cardClass}><h3 className="font-semibold text-slate-900">{t("likesTitle")}</h3><p className="mt-3 text-sm leading-7 text-slate-600">{t("likesDesc")}</p></article>
          <article className={cardClass}>
            <h3 className="font-semibold text-slate-900">{t("commentsTitle")}</h3>
            <p className="mt-3 text-sm leading-7 text-slate-600">
              {t("commentsDesc")}
              {locale !== "en" ? (
                <>{" "}<Link href={localizedPath(locale, "/comment-viewer")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("commentViewerLink")}</Link></>
              ) : null}
            </p>
          </article>
        </div>
        {locale === "en" ? (
          <div className="mx-auto mt-10 max-w-3xl">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">{t("readCommentsHeading")}</h2>
            <p className="mt-3 leading-relaxed text-slate-600">
              {t("readCommentsBeforeLink")}{" "}
              <Link href="/comment-viewer" className="font-semibold text-indigo-600 hover:text-indigo-700">{t("readCommentsLink")}</Link>
              {" "}{t("readCommentsAfterLink")}
            </p>
          </div>
        ) : null}
      </section>

      <section data-section="use-cases" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("useCasesHeading")}</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2">{[
          [t("useCase1Title"), t("useCase1Desc")],
          [t("useCase2Title"), t("useCase2Desc")],
          [t("useCase3Title"), t("useCase3Desc")],
          [t("useCase4Title"), t("useCase4Desc")],
        ].map(([title, text]) => <article key={title} className={cardClass}><h3 className="font-semibold text-slate-900">{title}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p></article>)}</div>
      </section>

      <section data-section="viewer-comparison" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("comparisonHeading")}</h2>
        <div className="mx-auto mt-8 max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><table className="w-full text-left"><thead><tr className="border-b border-slate-200"><th className="p-4 text-sm font-semibold text-slate-500">{tComparison("toolColumn")}</th><th className="p-4 text-sm font-semibold text-slate-500">{tComparison("bestForColumn")}</th></tr></thead><tbody><tr className="border-b border-slate-100"><td className="p-4 font-semibold text-slate-900">{t("comparisonTool1")}</td><td className="p-4 text-sm text-slate-600">{t("comparisonBest1")}</td></tr><tr><td className="p-4 font-semibold text-slate-900">{t("comparisonTool2")}</td><td className="p-4 text-sm text-slate-600">{t("comparisonBest2")}</td></tr></tbody></table></div>
        <div className="mt-6 flex flex-col items-center gap-4 text-center">
          <Link href={localizedPath(locale, "/")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("comparisonLink1")}</Link>
          <p className="text-slate-600">
            {locale === "en" ? "For saved Stories, you can " : null}
            <Link href={localizedPath(locale, "/highlights-viewer")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("comparisonLink2")}</Link>
            {locale === "en" ? (
              <>
                {" on the account’s public profile. For Stories that are still live, use "}
                <Link href="/anonymous-story-viewer" className="font-semibold text-indigo-600 hover:text-indigo-700">the anonymous story viewer</Link>.
              </>
            ) : null}
          </p>
        </div>
      </section>

      <ComparisonTable
        dataSection="app-comparison"
        title={t("appComparisonHeading")}
        description={null}
      />

      <section data-section="pricing" className="container-page py-14"><div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm"><h2 className="text-2xl font-bold tracking-tight text-slate-900">{t("pricingHeading")}</h2><p className="mt-3 text-slate-600">{freeTierEnabled ? t("pricingBodyFree", packPrices) : t("pricingBodyPaid", packPrices)}</p><div className="mt-4"><Link href={localizedPath(locale, "/pricing")} className="inline-flex font-semibold text-indigo-600 hover:text-indigo-700">{t("pricingLink")}</Link></div></div></section>

      <section data-section="faq" id="faq" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("faqHeading")}</h2>
        <div className="mx-auto mt-10 max-w-3xl space-y-3">{faqItems.map((item) => <details key={item.question} className="rounded-xl border border-slate-200 bg-white shadow-sm"><summary className="cursor-pointer px-5 py-4 font-semibold text-slate-900">{item.question}</summary><p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{item.answer}{item.key === "q8" ? <> <Link href={localizedPath(locale, "/comment-viewer")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("commentViewerLink")}</Link></> : null}</p></details>)}</div>
        <p className="mt-8 text-center text-sm text-slate-600"><Link href={localizedPath(locale, "/guides")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("faqGuidesLink")}</Link></p>
      </section>

      <section data-section="bottom-cta" className="container-page py-14"><div className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-14 text-center"><h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{freeTierEnabled ? t("bottomCtaHeadingFree") : t("bottomCtaHeadingPaid")}</h2><p className="mt-3 text-sm text-indigo-100">{freeTierEnabled ? t("bottomCtaSubheadingFree") : t("bottomCtaSubheadingPaid")}</p><div className="mt-7 flex flex-wrap justify-center gap-4"><a href="#post-search" className="rounded-xl bg-white px-7 py-3 font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50">{t("bottomCtaButton")}</a><Link href={localizedPath(locale, "/comment-viewer")} className="rounded-xl border border-white/30 px-7 py-3 font-semibold text-white hover:bg-white/10">{t("bottomCtaCommentLink")}</Link></div><Link href={localizedPath(locale, "/")} className="mt-5 inline-flex text-sm font-semibold text-indigo-100 hover:text-white">{t("bottomCtaProfileLink")}</Link></div></section>
    </>
  );
}
