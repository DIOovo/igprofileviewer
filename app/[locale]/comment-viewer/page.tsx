import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import CommentViewerTool from "@/components/CommentViewerTool";
import JsonLd from "@/components/JsonLd";
import ToolNavigation from "@/components/ToolNavigation";
import TrustBar from "@/components/TrustBar";
import { localizedPath } from "@/lib/auth/paths";
import { formatBillingPrice } from "@/lib/currency";
import { resolveCurrency } from "@/lib/currency-server";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

const FAQ_KEYS = ["q1", "q2", "q3", "q4"] as const;
const cardClass = "rounded-2xl border border-slate-200 bg-white p-6 shadow-sm";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations("commentViewer");
  return buildPageMetadata({
    locale: locale as any,
    path: "/comment-viewer",
    title: t("title"),
    description: t("description"),
  });
}

export default async function CommentViewerPage() {
  const locale = await getLocale();
  const [t, currency] = await Promise.all([getTranslations("commentViewer"), resolveCurrency(locale)]);
  const canonicalUrl = `${site.url}${localizedPath(locale, "/comment-viewer")}`;
  const faqItems = FAQ_KEYS.map((key) => ({
    question: t(`faq.${key}` as any),
    answer: t(`faq.${key.replace("q", "a")}` as any),
  }));
  const packPrices = {
    credits1000: formatBillingPrice("credits_1000", currency),
    credits2500: formatBillingPrice("credits_2500", currency),
  };

  const webAppSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "ScanInsta Instagram Comment Viewer",
    url: canonicalUrl,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    description: t("description"),
  };
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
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
          <div className="mt-7"><ToolNavigation active="comments" /></div>
          <div className="mt-6"><CommentViewerTool currency={currency} /></div>
        </div>
      </section>

      <section data-section="trust-bar" className="border-b border-slate-200 bg-white py-5"><TrustBar /></section>

      <section data-section="how-it-works" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("howHeading")}</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[t("howStep1"), t("howStep2"), t("howStep3")].map((title, index) => (
            <article key={title} className={cardClass}>
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">{index + 1}</div>
              <h3 className="font-semibold text-slate-900">{title}</h3>
            </article>
          ))}
        </div>
      </section>

      <section data-section="how-comments-work" className="container-page py-14">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("howCommentsHeading")}</h2>
          <div className="mt-8 space-y-4 text-sm leading-7 text-slate-600 sm:text-base">
            <p>{t("howCommentsP1")}</p>
            <p>{t("howCommentsP2")}</p>
            <p>{t("howCommentsP3")}</p>
            <p>{t("howCommentsP4")}</p>
          </div>
        </div>
      </section>

      <section data-section="limits" className="container-page py-14">
        <div className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("limitsHeading")}</h2>
          <p className="mt-4 leading-7 text-slate-600">{t("limitsBody")}</p>
          <ul className="mt-6 space-y-3 text-sm leading-6 text-slate-600">
            <li>{t("limit1")}</li>
            <li>{t("limit2")}</li>
            <li>{t("limit3")}</li>
            <li>{t("limitsPackNote", packPrices)}</li>
          </ul>
          <p className="mt-6 text-sm text-slate-600">
            <Link href={localizedPath(locale, "/post-viewer")} className="font-semibold text-indigo-600 hover:text-indigo-700">{t("postViewerLink")}</Link>
          </p>
        </div>
      </section>

      <section data-section="faq" className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{t("faqHeading")}</h2>
        <div className="mx-auto mt-10 max-w-3xl space-y-3">
          {faqItems.map((item) => (
            <details key={item.question} className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <summary className="cursor-pointer px-5 py-4 font-semibold text-slate-900">{item.question}</summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section data-section="bottom-cta" className="container-page py-14">
        <div className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-14 text-center">
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{t("ctaHeading")}</h2>
          <p className="mt-3 text-sm text-indigo-100">{t("ctaBody")}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-4">
            <a href="#comment-search" className="rounded-xl bg-white px-7 py-3 font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50">{t("ctaButton")}</a>
            <Link href={localizedPath(locale, "/post-viewer")} className="rounded-xl border border-white/30 px-7 py-3 font-semibold text-white hover:bg-white/10">{t("ctaPostViewerLink")}</Link>
          </div>
        </div>
      </section>
    </>
  );
}
