import type { Metadata } from "next";
import Link from "next/link";
import { Check, ChevronDown, Minus } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import PricingPlans from "@/components/PricingPlans";
import CurrencySwitcher from "@/components/CurrencySwitcher";
import JsonLd from "@/components/JsonLd";
import BillingCheckoutButton from "@/components/BillingCheckoutButton";
import { skuForCreditPack } from "@/lib/billing/products";
import {
  formatBillingPrice,
  formatPrice,
  getBillingPrice,
  type Currency,
} from "@/lib/currency";
import { resolveCurrency } from "@/lib/currency-server";
import { PLAN_LIMITS, CREDIT_PACKS as ENTITLEMENT_CREDIT_PACKS } from "@/lib/entitlements/plans";
import { ogImage, site } from "@/lib/site";
import { isFreeTierEnabled } from "@/lib/feature-flags";
import { buildPageMetadata } from "@/lib/i18n/page-metadata";
import { normalizeToolReturnTo } from "@/lib/auth/paths";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations("pricing");
  const freeTierEnabled = await isFreeTierEnabled();
  const currency = await resolveCurrency(locale);
  const description = t(
    freeTierEnabled ? "description" : "descriptionPaid",
    { startingPrice: formatBillingPrice("plus_monthly", currency) },
  );

  return buildPageMetadata({
    locale: locale as any,
    path: "/pricing",
    title: t("title"),
    description,
    openGraph: {
      type: "website",
      images: [ogImage],
    },
    twitter: {
      images: [ogImage.url],
    },
  });
}

function Cell({ value, includedLabel, notIncludedLabel }: { value: string; includedLabel: string; notIncludedLabel: string }) {
  if (value === "✓") {
    return (
      <>
        <Check className="mx-auto h-4 w-4 text-emerald-600" aria-hidden="true" />
        <span className="sr-only">{includedLabel}</span>
      </>
    );
  }
  if (value === "—") {
    return (
      <>
        <Minus className="mx-auto h-4 w-4 text-slate-300" aria-hidden="true" />
        <span className="sr-only">{notIncludedLabel}</span>
      </>
    );
  }
  return <span className="text-sm text-slate-700">{value}</span>;
}

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const [t, tPass, locale, query] = await Promise.all([
    getTranslations("pricing"),
    getTranslations("oneTimePass"),
    getLocale(),
    searchParams,
  ]);
  const freeTierEnabled = await isFreeTierEnabled();
  const currency = await resolveCurrency(locale);
  const passReturnTo = normalizeToolReturnTo(query.returnTo, locale);

  const trustItems = freeTierEnabled
    ? [t("trustNoSignup"), t("trustPublicData")]
    : [t("trustPublicData")];

  const comparisonRows = buildComparisonRows(t, currency);
  const allPlansItems = [t("allPlansItem1"), t("allPlansItem2"), t("allPlansItem3")];
  const creditPacks = [
    { name: "Pack A", sku: "credits_1000" as const, credits: ENTITLEMENT_CREDIT_PACKS.pack_1000.credits },
    { name: "Pack B", sku: "credits_2500" as const, credits: ENTITLEMENT_CREDIT_PACKS.pack_2500.credits },
  ];
  const creditPackNotes = [t("creditPackNote1"), t("creditPackNote2"), t("creditPackNote3")];
  const useCaseCards = buildUseCaseCards(t, freeTierEnabled);
  const faqItems = buildFaqItems(t, freeTierEnabled, currency);

  return (
    <>
      <JsonLd
        data={[
          buildFaqPageSchema(faqItems),
          freeTierEnabled ? buildSoftwareApplicationSchema(t, currency) : null,
          buildOneTimePassSchema(tPass, currency),
          buildBreadcrumbSchema(t),
        ].filter(Boolean)}
      />
      {/* 1. H1 + subtitle + trust bar */}
      <section className="border-b border-slate-200 bg-white">
        <div className="container-page py-12 sm:py-16">
          <div className="mx-auto max-w-2xl text-center">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              {t("h1")}
            </h1>
            <p className="mt-4 text-base text-slate-600 sm:text-lg">
              {freeTierEnabled ? t("subtitleFree") : t("subtitlePaid")}
            </p>
            <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-slate-500">
              {trustItems.map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 2. Monthly / Yearly toggle + plan cards */}
      <section className="container-page py-14">
        <div className="mb-6 flex justify-center">
          <CurrencySwitcher initialCurrency={currency} />
        </div>
        <PricingPlans freeTierEnabled={freeTierEnabled} currency={currency} />
      </section>

      {/* 3. Full feature comparison table */}
      <section className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {t("comparePlans")}
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-sm text-slate-600">
          {t("comparison.note", {
            plusCredits: PLAN_LIMITS.plus.monthlyCredits.toLocaleString("en-US"),
            proCredits: PLAN_LIMITS.pro.monthlyCredits.toLocaleString("en-US"),
            teamCredits: PLAN_LIMITS.team.monthlyCredits.toLocaleString("en-US"),
          })}
        </p>
        <div className="relative mt-10 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="px-5 py-4 text-sm font-semibold text-slate-500">
                  {t("featureColumn")}
                </th>
                <th className="px-5 py-4 text-sm font-semibold text-slate-900">
                  Plus
                </th>
                <th className="bg-indigo-50/60 px-5 py-4 text-sm font-semibold text-slate-900">
                  Pro
                </th>
                <th className="px-5 py-4 text-sm font-semibold text-slate-900">
                  Team
                </th>
                {freeTierEnabled ? (
                  <th className="px-5 py-4 text-sm font-semibold text-slate-900">
                    Free
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {comparisonRows.map((row) => (
                <tr
                  key={row.feature}
                  className="border-b border-slate-100 last:border-0"
                >
                  <td className="px-5 py-4 text-sm font-medium text-slate-700">
                    {row.feature}
                  </td>
                  <td className="px-5 py-4 text-center">
                    <Cell value={row.plus} includedLabel={t("included")} notIncludedLabel={t("notIncluded")} />
                  </td>
                  <td className="bg-indigo-50/60 px-5 py-4 text-center">
                    <Cell value={row.pro} includedLabel={t("included")} notIncludedLabel={t("notIncluded")} />
                  </td>
                  <td className="px-5 py-4 text-center">
                    <Cell value={row.team} includedLabel={t("included")} notIncludedLabel={t("notIncluded")} />
                  </td>
                  {freeTierEnabled ? (
                    <td className="px-5 py-4 text-center">
                      <Cell value={row.free} includedLabel={t("included")} notIncludedLabel={t("notIncluded")} />
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. All plans include */}
      <section className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {t("allPlansInclude")}
        </h2>
        <ul className="mx-auto mt-8 grid max-w-3xl gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {allPlansItems.map((item) => (
            <li
              key={item}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 shadow-sm"
            >
              <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      </section>

      {/* 4b. One-Time Pass */}
      <section id="one-time-pass" className="container-page scroll-mt-24 py-14">
        <div className="mx-auto max-w-xl rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-white p-7 shadow-sm sm:p-9">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-indigo-600">
            {tPass("title")}
          </h2>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-4xl font-bold tracking-tight text-slate-900">
              {formatBillingPrice("pass_1", currency)}
            </span>
          </div>
          <p className="mt-3 text-slate-600">{tPass("tagline")}</p>
          <ul className="mt-5 space-y-2 text-sm text-slate-700">
            {["feature1", "feature2", "feature3", "feature4", "feature5"].map((key) => (
              <li key={key} className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{tPass(key as any)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-slate-500">{tPass("commentViewerNote")}</p>
          <div className="mt-6">
            <BillingCheckoutButton
              sku="pass_1"
              currency={currency}
              returnTo={passReturnTo}
              label={tPass("buy")}
              className="block w-full rounded-xl bg-indigo-600 px-4 py-3 text-center text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
            />
          </div>
        </div>
      </section>

      {/* 4c. Extra credit packs */}
      <section className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {t("extraCreditPacks")}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-sm text-slate-600">
          {t("creditPackTagline")}
        </p>
        <div className="mx-auto mt-8 grid max-w-2xl gap-6 sm:grid-cols-2">
          {creditPacks.map((pack) => {
            const sku = skuForCreditPack(pack.credits);
            return (
              <div
                key={pack.name}
                className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm"
              >
                <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  {pack.name}
                </p>
                <div className="mt-3 flex items-baseline justify-center gap-1">
                  <span className="text-4xl font-bold tracking-tight text-slate-900">
                    {formatBillingPrice(pack.sku, currency)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {t("credits", { count: pack.credits.toLocaleString("en-US") })}
                </p>
                {sku ? (
                  <div className="mt-5">
                    <BillingCheckoutButton
                      sku={sku}
                      label={t("buy")}
                      currency={currency}
                      className="block w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        <ul className="mx-auto mt-8 flex max-w-2xl flex-col items-center gap-2 text-sm text-slate-500 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-6">
          {creditPackNotes.map((note) => (
            <li key={note} className="flex items-center gap-1.5">
              <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              <span>{note}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 5. Which plan use-case cards */}
      <section className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {t("whichPlan")}
        </h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {useCaseCards.map(({ scenario, plan }) => (
            <div
              key={scenario}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <p className="text-sm leading-relaxed text-slate-600">{scenario}</p>
              <p className="mt-4 text-sm font-semibold text-indigo-600">
                {t("recommended", { plan })}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. FAQ */}
      <section className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {t("faqHeading")}
        </h2>
        <div className="mx-auto mt-10 max-w-3xl space-y-3">
          {faqItems.map((item) => (
            <details
              key={item.question}
              className="group rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-900 sm:text-base">
                <span>{item.question}</span>
                <ChevronDown
                  className="h-5 w-5 shrink-0 text-slate-400 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="px-5 pb-5 text-sm leading-relaxed text-slate-600">
                {item.answer}
              </div>
            </details>
          ))}
        </div>
      </section>

      {/* 7. Bottom CTA */}
      <section className="container-page py-14">
        <div className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-14 text-center">
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {freeTierEnabled ? t("bottomCtaFree") : t("bottomCtaPaid")}
          </h2>
          <p className="mt-3 text-sm text-indigo-100">
            {freeTierEnabled
              ? t("bottomTextFree", {
                  startingPrice: formatBillingPrice("plus_monthly", currency),
                })
              : t("bottomTextPaid", {
                  startingPrice: formatBillingPrice("plus_monthly", currency),
                })}
          </p>
          <Link
            href="/#search"
            className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-7 py-3 text-base font-semibold text-indigo-700 shadow-sm transition-colors hover:bg-indigo-50"
          >
            {t("viewProfile")}
          </Link>
        </div>
      </section>
    </>
  );
}

type TranslationFn = Awaited<ReturnType<typeof getTranslations<"pricing">>>;

function buildComparisonRows(t: TranslationFn, currency: Currency) {
  const teamMonthlyCredits = PLAN_LIMITS.team.monthlyCredits.toLocaleString("en-US");
  const plusMonthlyCredits = PLAN_LIMITS.plus.monthlyCredits.toLocaleString("en-US");
  const proMonthlyCredits = PLAN_LIMITS.pro.monthlyCredits.toLocaleString("en-US");

  return [
    { feature: t("comparison.batchLimit"), plus: String(PLAN_LIMITS.plus.batchSize), pro: String(PLAN_LIMITS.pro.batchSize), team: PLAN_LIMITS.team.batchSize.toLocaleString("en-US"), free: "—" },
    { feature: t("comparison.csvExport"), plus: "✓", pro: "✓", team: "✓", free: "—" },
    { feature: t("comparison.trackedProfiles"), plus: "—", pro: String(PLAN_LIMITS.pro.trackingProfiles), team: String(PLAN_LIMITS.team.trackingProfiles), free: "—" },
    { feature: t("comparison.history"), plus: "—", pro: "—", team: "—", free: "—" },
    { feature: t("comparison.api"), plus: "—", pro: "—", team: PLAN_LIMITS.team.apiAccess ? "✓" : "—", free: "—" },
    { feature: t("comparison.seats"), plus: "—", pro: "—", team: String(PLAN_LIMITS.team.seats), free: "—" },
    { feature: t("comparison.monthlyCredits"), plus: `${plusMonthlyCredits} ${t("comparison.perMonth")}`, pro: `${proMonthlyCredits} ${t("comparison.perMonth")}`, team: `${teamMonthlyCredits} ${t("comparison.perMonth")}`, free: t("comparison.noMonthlyCredits") },
    { feature: t("comparison.price"), plus: t("comparison.pricePlus", { price: formatBillingPrice("plus_monthly", currency) }), pro: t("comparison.pricePro", { price: formatBillingPrice("pro_monthly", currency) }), team: t("comparison.priceTeam", { price: formatBillingPrice("team_monthly", currency) }), free: t("comparison.priceFree", { price: formatPrice(currency, 0) }) },
  ];
}

function buildUseCaseCards(t: TranslationFn, freeTierEnabled: boolean) {
  const cards = [
    { scenario: t("useCases.scenario1"), planKey: freeTierEnabled ? "planFree" : "planPlus" },
    { scenario: t("useCases.scenario2"), planKey: "planPlusPro" },
    { scenario: t("useCases.scenario3"), planKey: "planTeam" },
  ];
  return cards.map((c) => ({
    scenario: c.scenario,
    plan: t(`useCases.${c.planKey}`),
  }));
}

interface FaqItem {
  question: string;
  answer: string;
}

const PRICING_FAQ_KEYS = ["q1", "q2", "q3", "q4", "q5", "q6", "q7"] as const;
const PRICING_FREE_TIER_FAQ_KEYS = new Set(["q2"]);

function buildFaqItems(t: TranslationFn, freeTierEnabled: boolean, currency: Currency): FaqItem[] {
  const keys = freeTierEnabled
    ? PRICING_FAQ_KEYS
    : PRICING_FAQ_KEYS.filter((k) => !PRICING_FREE_TIER_FAQ_KEYS.has(k));

  return keys.map((key) => {
    const questionKey = `faq.${key}` as any;
    const answerKey = `faq.a${key.slice(1)}` as any;
    let answer: string;
    if (!freeTierEnabled && key === "q1") {
      answer = t("faq.a1Paid", pricingValues(currency));
    } else if (!freeTierEnabled && key === "q4") {
      answer = t("faq.a4Paid");
    } else if (key === "q1") {
      answer = t("faq.a1", pricingValues(currency));
    } else {
      answer = t(answerKey);
    }
    return {
      question: t(questionKey),
      answer,
    };
  });
}

function buildFaqPageSchema(items: FaqItem[]) {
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

function pricingValues(currency: Currency) {
  return {
    startingPrice: formatBillingPrice("plus_monthly", currency),
    plusMonthly: formatBillingPrice("plus_monthly", currency),
    plusYearly: formatBillingPrice("plus_yearly", currency),
    proMonthly: formatBillingPrice("pro_monthly", currency),
    proYearly: formatBillingPrice("pro_yearly", currency),
    teamMonthly: formatBillingPrice("team_monthly", currency),
    teamYearly: formatBillingPrice("team_yearly", currency),
    credits1000: formatBillingPrice("credits_1000", currency),
    credits2500: formatBillingPrice("credits_2500", currency),
  };
}

function buildSoftwareApplicationSchema(t: TranslationFn, currency: Currency) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: site.name,
    url: `${site.url}/pricing`,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    description: t("description", pricingValues(currency)),
    offers: {
      "@type": "AggregateOffer",
      lowPrice: "0",
      highPrice: currency === "EUR"
        ? getBillingPrice("team_monthly", currency).toFixed(2)
        : String(getBillingPrice("team_monthly", currency)),
      priceCurrency: currency,
      offerCount: "4",
    },
  };
}

function buildOneTimePassSchema(
  t: Awaited<ReturnType<typeof getTranslations<"oneTimePass">>>,
  currency: Currency,
) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `ScanInsta ${t("title")}`,
    description: t("tagline"),
    offers: {
      "@type": "Offer",
      price: getBillingPrice("pass_1", currency).toFixed(2),
      priceCurrency: currency,
      availability: "https://schema.org/InStock",
      url: `${site.url}/pricing#one-time-pass`,
    },
  };
}

function buildBreadcrumbSchema(t: TranslationFn) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: t("breadcrumbHome"),
        item: `${site.url}/`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: t("breadcrumbPricing"),
        item: `${site.url}/pricing`,
      },
    ],
  };
}
