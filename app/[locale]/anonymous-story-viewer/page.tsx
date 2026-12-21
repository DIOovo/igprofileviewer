import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CirclePlay, Clock, Images, CircleUserRound } from "lucide-react";
import AnonymousStoryViewerTool from "@/components/AnonymousStoryViewerTool";
import ComparisonTable from "@/components/ComparisonTable";
import JsonLd from "@/components/JsonLd";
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

const STORY_FREE_TIER_FAQ_KEYS = new Set(["q7"]);
const STORY_FAQ_KEYS = ["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"] as const;
const STORY_FAQ_WITH_LINKS: Record<string, { href: string; labelKey: string }> = {
  q5: { href: "/highlights-viewer", labelKey: "q5LinkLabel" },
  q8: { href: "/highlights-viewer", labelKey: "q8LinkLabel" },
};

function getFilteredFaqKeys(freeTierEnabled: boolean) {
  return STORY_FAQ_KEYS.filter((key) => freeTierEnabled || !STORY_FREE_TIER_FAQ_KEYS.has(key));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations("anonymousStoryViewer");
  const imageUrl = `${site.url}/og/anonymous-story-viewer.jpg`;
  const imageAlt = locale === "en" ? "Instagram Anonymous Story Viewer" : t("h1");

  return buildPageMetadata({
    locale: locale as any,
    path: "/anonymous-story-viewer",
    title: t("title"),
    description: t("description"),
    openGraph: {
      images: [{
        url: imageUrl,
        width: 1200,
        height: 630,
        alt: imageAlt,
      }],
    },
    twitter: {
      images: [{ url: imageUrl, alt: imageAlt }],
    },
  });
}

const cardClass = "rounded-2xl border border-slate-200 bg-white p-6 shadow-sm";

export default async function AnonymousStoryViewerPage() {
  const locale = await getLocale();
  const [freeTierEnabled, t, currency] = await Promise.all([
    isFreeTierEnabled(),
    getTranslations("anonymousStoryViewer"),
    resolveCurrency(locale),
  ]);

  const filteredFaqKeys = getFilteredFaqKeys(freeTierEnabled);
  const packPrices = {
    credits1000: formatBillingPrice("credits_1000", currency),
    credits2500: formatBillingPrice("credits_2500", currency),
  };
  const faqItems = filteredFaqKeys.map((key) => {
    const item: { question: string; answer: string; links?: { href: string; label: string }[] } = {
      question: t(`faq.${key}` as any),
      answer: t(`faq.${key.replace("q", "a")}` as any),
    };
    const linkInfo = STORY_FAQ_WITH_LINKS[key];
    if (linkInfo) {
      item.links = [{ href: localizedPath(locale, linkInfo.href), label: t(`faq.${linkInfo.labelKey}` as any) }];
    }
    return item;
  });

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
  const homeUrl = `${site.url}${localizedPath(locale, "/")}`;
  const canonicalUrl = `${site.url}${localizedPath(locale, "/anonymous-story-viewer")}`;
  const isSpanish = locale === "es";

  const webAppSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: isSpanish ? "ScanInsta Visor anónimo de Stories" : "ScanInsta Anonymous Story Viewer",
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

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: isSpanish ? "Inicio" : "Home", item: homeUrl },
      { "@type": "ListItem", position: 2, name: isSpanish ? "Visor anónimo de Stories" : "Anonymous Story Viewer", item: canonicalUrl },
    ],
  };

  return (
    <>
      <JsonLd data={webAppSchema} />
      <JsonLd data={faqSchema} />
      <JsonLd data={breadcrumbSchema} />

      <section data-section="hero-tool" className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-indigo-50/70 to-transparent" />
        <div className="container-page relative py-12 sm:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">{t("h1")}</h1>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">{t("subtitle")}</p>
          </div>
          <div className="mt-7"><ToolNavigation active="story" /></div>
          <div className="mt-6"><AnonymousStoryViewerTool currency={currency} /></div>
          <div className="mt-7"><TrustBar /></div>
        </div>
      </section>

      <section data-section="example-output" className="container-page py-14" aria-labelledby="story-example-heading">
        <div className="mx-auto max-w-3xl">
          <h2 id="story-example-heading" className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("exampleHeading")}</h2>
          <article className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="grid gap-6 sm:grid-cols-[220px_1fr] sm:items-center">
              <div className="relative mx-auto aspect-[9/16] w-full max-w-[220px] overflow-hidden rounded-xl bg-slate-100">
                <Image
                  src="/anonymous-story-viewer/anonymous-story-viewer-example.jpg"
                  alt="Captured public Instagram Story example"
                  fill
                  className="object-cover"
                  sizes="220px"
                />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">{t("exampleLabel")}</p>
                <h3 className="mt-2 text-xl font-bold text-slate-900">{t("exampleTitle")}</h3>
                <p className="mt-3 text-sm leading-7 text-slate-600">{t("exampleDesc")}</p>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section data-section="how-it-works" id="how-it-works" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("howItWorksHeading")}</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[t("howItWorksStep1"), t("howItWorksStep2"), t("howItWorksStep3")].map((title, index) => <div key={title} className={cardClass}><div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">{index + 1}</div><h3 className="font-semibold text-slate-900">{title}</h3></div>)}
        </div>
      </section>

      <section data-section="what-you-can-see" id="features" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("whatYouCanSeeHeading")}</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {[
            { title: t("canSee1Title"), text: t("canSee1Desc") },
            { title: t("canSee2Title"), text: t("canSee2Desc") },
            { title: t("canSee3Title"), text: t("canSee3Desc") },
            { title: t("canSee4Title"), text: t("canSee4Desc") },
          ].map((card, index) => { const CardIcon = [CirclePlay, Images, Clock, CircleUserRound][index]; return <div key={card.title} className={cardClass}><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><CardIcon className="h-5 w-5" aria-hidden="true" /></div><h3 className="font-semibold text-slate-900">{card.title}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{card.text}</p></div>; })}
        </div>
      </section>

      <section data-section="how-anonymous-works" className="container-page py-14">
        <article className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("howAnonymousHeading")}</h2>
          <div className="mt-5 space-y-4 leading-relaxed text-slate-600">
            <p>{t("howAnonymous1")}</p>
            <p>{t("howAnonymous2")}</p>
            {locale !== "en" ? (
              <>
                <p>{t("howAnonymous3")}</p>
                <p>{t("howAnonymous4")}</p>
              </>
            ) : null}
          </div>
        </article>
      </section>

      <section data-section="cannot-see" className="container-page py-14">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("cannotSeeHeading")}</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {[t("cannotSee1"), t("cannotSee2"), t("cannotSee3"), t("cannotSee4"), t("cannotSee5")].map((item) => <li key={item} className={cardClass}><h3 className="font-semibold text-slate-900">{item}</h3></li>)}
          </ul>
          <p className="mt-6 leading-relaxed text-slate-600">{t("cannotSeeExplanation")}</p>
        </div>
      </section>

      <section data-section="related-tools" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("relatedToolsHeading")}</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          <article className={cardClass}>
            <h3 className="text-lg font-semibold text-slate-900">{t("related1Title")}</h3>
            <p className="mt-3 text-sm leading-7 text-slate-600">{t("related1Desc")}</p>
            <p className="mt-4 text-slate-600">
              {locale === "en" ? "Try the " : null}
              <Link href={localizedPath(locale, "/highlights-viewer")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("related1Link")}</Link>
              {locale === "en" ? "." : null}
            </p>
          </article>
          <article className={cardClass}><h3 className="text-lg font-semibold text-slate-900">{t("related2Title")}</h3><p className="mt-3 text-sm leading-7 text-slate-600">{t("related2Desc")}</p><Link href={localizedPath(locale, "/post-viewer")} className="mt-4 inline-flex font-semibold text-indigo-600 hover:text-indigo-700">{t("related2Link")}</Link></article>
          <article className={cardClass}>
            <h3 className="text-lg font-semibold text-slate-900">{t("related3Title")}</h3>
            <p className="mt-3 text-sm leading-7 text-slate-600">{t("related3Desc")}</p>
            <Link href={localizedPath(locale, "/")} className="mt-4 inline-flex font-semibold text-indigo-600 hover:text-indigo-700">{t("related3Link")}</Link>
          </article>
        </div>
      </section>

      <section data-section="use-cases" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("useCasesHeading")}</h2>
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {[
            { title: t("useCase1"), description: t("useCase1Desc") },
            { title: t("useCase2"), description: t("useCase2Desc") },
            { title: t("useCase3"), description: t("useCase3Desc") },
            { title: t("useCase4"), description: t("useCase4Desc") },
          ].map((item) => <article key={item.title} className={cardClass}><h3 className="font-semibold text-slate-900">{item.title}</h3><p className="mt-3 text-sm leading-7 text-slate-600">{item.description}</p></article>)}
        </div>
      </section>

      <section data-section="intent-comparison" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("intentComparisonHeading")}</h2>
        <p className="mx-auto mt-5 max-w-3xl leading-relaxed text-slate-600">{t("intentComparisonBody")}</p>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <article className={cardClass}><h3 className="text-lg font-semibold text-slate-900">{t("intent1Title")}</h3><p className="mt-3 text-sm leading-7 text-slate-600">{t("intent1Desc")}</p></article>
          <article className={cardClass}><h3 className="text-lg font-semibold text-slate-900">{t("intent2Title")}</h3><p className="mt-3 text-sm leading-7 text-slate-600">{t("intent2Desc")}</p></article>
        </div>
      </section>

      <ComparisonTable
        dataSection="app-comparison"
        title={t("appComparisonHeading")}
        description={null}
      />

      <section data-section="free-to-start" className="container-page py-14">
        <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">{freeTierEnabled ? t("freeToStartHeadingFree") : t("freeToStartHeadingPaid")}</h2>
          {freeTierEnabled ? (
            <>
              <p className="mt-3 text-slate-600">{t("freeToStartBody1Free")}</p>
              <p className="mt-3 text-sm text-slate-500">{t("freeToStartBody2Free", packPrices)}</p>
            </>
          ) : (
            <p className="mt-3 text-slate-600">{t("freeToStartBodyPaid", packPrices)}</p>
          )}
          <div className="mt-4"><Link href={localizedPath(locale, "/pricing")} className="inline-flex font-semibold text-indigo-600 hover:text-indigo-700">{t("freeToStartLink")}</Link></div>
          <p className="mt-4 text-sm text-slate-600">{t("instapvBefore")}<Link href={localizedPath(locale, "/instapv-alternative")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("instapvLink")}</Link>{t("instapvAfter")}</p>
        </div>
      </section>

      <section data-section="faq" id="faq" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("faqHeading")}</h2>
        <div className="mx-auto mt-10 max-w-3xl space-y-3">
          {faqItems.map((item) => (
            <details key={item.question} className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <summary className="cursor-pointer px-5 py-4 font-semibold text-slate-900">{item.question}</summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{item.answer}</p>
              {"links" in item && item.links ? (
                <p className="px-5 pb-5 text-sm">
                  {item.links.map((link) => (
                    <Link key={link.href} href={link.href} className="inline-flex font-semibold text-indigo-600 hover:text-indigo-700">{link.label} →</Link>
                  ))}
                </p>
              ) : null}
            </details>
          ))}
        </div>
      </section>

      <section data-section="bottom-cta" className="container-page py-14">
        <div className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-14 text-center">
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{t("bottomCtaHeading")}</h2>
          <p className="mt-3 text-sm text-indigo-100">{t("bottomCtaSubheading")}</p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
            <a href="#story-search" className="rounded-xl bg-white px-7 py-3 font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50">{t("bottomCtaButton")}</a>
            <Link href={localizedPath(locale, "/highlights-viewer")} className="rounded-xl border border-white/30 px-7 py-3 font-semibold text-white hover:bg-white/10">{t("bottomCtaHighlightsLink")}</Link>
          </div>
        </div>
        <p className="mt-6 text-center text-xs text-slate-400">{t("publicDataStatement")}</p>
      </section>
    </>
  );
}
