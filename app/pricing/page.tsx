import type { Metadata } from "next";
import Link from "next/link";
import { Check, ChevronDown, Minus } from "lucide-react";
import PricingPlans from "@/components/PricingPlans";
import JsonLd from "@/components/JsonLd";
import BillingCheckoutButton from "@/components/BillingCheckoutButton";
import { skuForCreditPack } from "@/lib/billing/products";
import { ogImage, site } from "@/lib/site";
import {
  ALL_PLANS_INCLUDE,
  buildPricingFaqPageSchema,
  COMPARISON_ROWS,
  CREDIT_PACK_NOTES,
  CREDIT_PACKS,
  CREDIT_PACK_TAGLINE,
  PRICING_BREADCRUMB_SCHEMA,
  PRICING_DESCRIPTION,
  PRICING_FAQ_ITEMS,
  PRICING_SOFTWARE_APPLICATION_SCHEMA,
  USE_CASE_CARDS,
} from "@/lib/pricing";
import { isFreeTierEnabled } from "@/lib/feature-flags";

const title = "Pricing — Instagram Profile Viewer Plans | ScanInsta";

export async function generateMetadata(): Promise<Metadata> {
  const freeTierEnabled = await isFreeTierEnabled();
  const description = freeTierEnabled
    ? PRICING_DESCRIPTION
    : PRICING_DESCRIPTION.replace("Free to start with 3 standard viewer lookups a day plus 1 separate Story lookup. ", "");
  return {
    title,
    description,
    alternates: { canonical: "/pricing" },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      url: `${site.url}/pricing`,
      title,
      description,
      siteName: site.name,
      images: [ogImage],
    },
    twitter: { card: "summary_large_image", title, description, images: [ogImage.url] },
  };
}

const TRUST_ITEMS = ["No signup for free tier", "Public data only"];

function Cell({ value }: { value: string }) {
  if (value === "✓") {
    return (
      <>
        <Check className="mx-auto h-4 w-4 text-emerald-600" aria-hidden="true" />
        <span className="sr-only">Included</span>
      </>
    );
  }
  if (value === "—") {
    return (
      <>
        <Minus className="mx-auto h-4 w-4 text-slate-300" aria-hidden="true" />
        <span className="sr-only">Not included</span>
      </>
    );
  }
  return <span className="text-sm text-slate-700">{value}</span>;
}

export default async function PricingPage() {
  const freeTierEnabled = await isFreeTierEnabled();
  const trustItems = freeTierEnabled
    ? TRUST_ITEMS
    : TRUST_ITEMS.filter((t) => !t.toLowerCase().includes("free"));
  return (
    <>
      <JsonLd
        data={[
          buildPricingFaqPageSchema(freeTierEnabled),
          freeTierEnabled ? PRICING_SOFTWARE_APPLICATION_SCHEMA : null,
          PRICING_BREADCRUMB_SCHEMA,
        ].filter(Boolean)}
      />
      {/* 1. H1 + subtitle + trust bar */}
      <section className="border-b border-slate-200 bg-white">
        <div className="container-page py-12 sm:py-16">
          <div className="mx-auto max-w-2xl text-center">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Pricing
            </h1>
            <p className="mt-4 text-base text-slate-600 sm:text-lg">
              {freeTierEnabled
                ? "Start free. Upgrade when you need to check profiles in bulk."
                : "Upgrade when you need to check profiles in bulk."}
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
        <PricingPlans freeTierEnabled={freeTierEnabled} />
      </section>

      {/* 3. Full feature comparison table */}
      <section className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Compare plans
        </h2>
        <div className="mt-10 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="px-5 py-4 text-sm font-semibold text-slate-500">
                  Feature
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
              {COMPARISON_ROWS.map((row) => (
                <tr
                  key={row.feature}
                  className="border-b border-slate-100 last:border-0"
                >
                  <td className="px-5 py-4 text-sm font-medium text-slate-700">
                    {row.feature}
                  </td>
                  <td className="px-5 py-4 text-center">
                    <Cell value={row.plus} />
                  </td>
                  <td className="bg-indigo-50/60 px-5 py-4 text-center">
                    <Cell value={row.pro} />
                  </td>
                  <td className="px-5 py-4 text-center">
                    <Cell value={row.team} />
                  </td>
                  {freeTierEnabled ? (
                    <td className="px-5 py-4 text-center">
                      <Cell value={row.free} />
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
          All plans include
        </h2>
        <ul className="mx-auto mt-8 grid max-w-3xl gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ALL_PLANS_INCLUDE.map((item) => (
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

      {/* 4b. Extra credit packs */}
      <section className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Extra credit packs
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-sm text-slate-600">
          {CREDIT_PACK_TAGLINE}
        </p>
        <div className="mx-auto mt-8 grid max-w-2xl gap-6 sm:grid-cols-2">
          {CREDIT_PACKS.map((pack) => {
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
                    ${pack.price}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {pack.credits.toLocaleString("en-US")} credits
                </p>
                {sku ? (
                  <div className="mt-5">
                    <BillingCheckoutButton
                      sku={sku}
                      label="Buy"
                      className="block w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        <ul className="mx-auto mt-8 flex max-w-2xl flex-col items-center gap-2 text-sm text-slate-500 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-6">
          {CREDIT_PACK_NOTES.map((note) => (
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
          Which plan fits you?
        </h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {USE_CASE_CARDS.map(({ scenario, plan }) => (
            <div
              key={scenario}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <p className="text-sm leading-relaxed text-slate-600">{scenario}</p>
              <p className="mt-4 text-sm font-semibold text-indigo-600">
                Recommended: {plan}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. FAQ */}
      <section className="container-page py-14">
        <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Pricing FAQ
        </h2>
        <div className="mx-auto mt-10 max-w-3xl space-y-3">
          {(freeTierEnabled
            ? PRICING_FAQ_ITEMS
            : PRICING_FAQ_ITEMS.filter((item) => item.question !== "Is there a free plan?")
          ).map((item) => (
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
            {freeTierEnabled ? "Start with the free plan" : "Choose a plan"}
          </h2>
          <p className="mt-3 text-sm text-indigo-100">
            {freeTierEnabled
              ? "3 standard lookups plus 1 Story lookup a day — no signup."
              : "Plans start at $9/month. No signup needed to browse."}
          </p>
          <Link
            href="/#search"
            className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-7 py-3 text-base font-semibold text-indigo-700 shadow-sm transition-colors hover:bg-indigo-50"
          >
            View a profile
          </Link>
        </div>
      </section>
    </>
  );
}
