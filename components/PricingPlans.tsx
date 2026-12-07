"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";
import { PLANS, type BillingPeriod } from "@/lib/pricing";
import { PLAN_LIMITS } from "@/lib/entitlements/plans";
import { skuForPlan } from "@/lib/billing/products";
import { formatPrice, getBillingPrice, type Currency } from "@/lib/currency";
import { PASS_CHECKOUT_INTENT_KEY } from "@/lib/billing/pass-checkout-intent";
import BillingCheckoutButton from "@/components/BillingCheckoutButton";
import { localizedPath } from "@/lib/auth/paths";

type PricingView = "credit_packs" | BillingPeriod;

function getPrice(
  plan: (typeof PLANS)[number],
  period: BillingPeriod,
  currency: Currency,
) {
  if (plan.id === "free") {
    return { amount: 0, unit: period === "yearly" ? "year" : "month" };
  }
  const sku = skuForPlan(plan.id, period);
  if (!sku) throw new Error(`Missing billing SKU for ${plan.id} ${period}`);
  return {
    amount: getBillingPrice(sku, currency),
    unit: period === "yearly" ? "year" : "month",
  };
}

export default function PricingPlans({
  children,
  freeTierEnabled = true,
  currency = "USD",
}: { children: ReactNode; freeTierEnabled?: boolean; currency?: Currency }) {
  const t = useTranslations("pricing");
  const locale = useLocale();
  useEffect(() => {
    // Returning here cancels the login-to-checkout journey, including BFCache.
    const clearIntent = () => {
      try { sessionStorage.removeItem(PASS_CHECKOUT_INTENT_KEY); } catch { /* Storage can be blocked. */ }
    };
    clearIntent();
    window.addEventListener("pageshow", clearIntent);
    return () => window.removeEventListener("pageshow", clearIntent);
  }, []);
  const [view, setView] = useState<PricingView>("credit_packs");
  const showCreditPacks = view === "credit_packs";
  const period = view === "yearly" ? "yearly" : "monthly";

  useEffect(() => {
    function showPacksFromLink() {
      if (window.location.hash === "#credit-packs") setView("credit_packs");
    }
    window.addEventListener("hashchange", showPacksFromLink);
    return () => window.removeEventListener("hashchange", showPacksFromLink);
  }, []);

  function selectView(option: PricingView) {
    setView(option);
    if (option !== "credit_packs" && window.location.hash === "#credit-packs") {
      const { pathname, search } = window.location;
      window.history.replaceState(window.history.state, "", pathname + search);
    }
  }

  return (
    <div id="credit-packs" className="scroll-mt-20">
      <div className="flex justify-center">
        <div
          role="group"
          aria-label={t("purchaseOptions")}
          className="inline-flex max-w-full items-stretch rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
        >
          {(["credit_packs", "monthly", "yearly"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => selectView(option)}
              data-plausible-click={`pricing_period_${option}`}
              data-plausible-section="pricing_period"
              aria-controls={option === "credit_packs" ? "pricing-credit-pack-options" : "pricing-subscription-options"}
              aria-pressed={view === option}
              className={`rounded-lg px-2.5 sm:px-4 py-2 text-sm font-semibold transition-colors ${
                view === option
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {option === "credit_packs" ? t("creditPacksTab") : t(option)}
            </button>
          ))}
        </div>
      </div>

      <div id="pricing-credit-pack-options" hidden={!showCreditPacks}>
        {children}
      </div>
      <div
        id="pricing-subscription-options"
        hidden={showCreditPacks}
        className={showCreditPacks ? undefined : "mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-4"}
      >
        {PLANS.map((plan) => {
          const { amount, unit } = getPrice(plan, period, currency);
          const checkoutSku = plan.id === "free" ? null : skuForPlan(plan.id, period);
          const showSave =
            period === "yearly" && plan.yearlyPrice !== null && plan.id !== "free";

          const planKey = plan.id as "plus" | "pro" | "team" | "free";
          const features = getPlanFeatures(planKey, t, freeTierEnabled);
          const quota = getPlanQuota(planKey, t, freeTierEnabled);
          const tagline = t(`plans.${planKey}.tagline`);
          const cta = t(`plans.${planKey}.cta`);
          const badge = plan.id === "pro" ? t("plans.pro.badge") : undefined;

          return (
            <div
              key={plan.id}
              className={`${plan.id === "free" ? "order-first md:order-none" : ""} relative flex flex-col rounded-2xl border bg-white p-6 shadow-sm ${
                badge ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200"
              }`}
            >
              <div className="flex h-6 items-center">
                {badge ? (
                  <span className="inline-flex rounded-full bg-indigo-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                    {badge}
                  </span>
                ) : null}
              </div>

              <h3 className="mt-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                {plan.name}
              </h3>
              <p className="mt-1 text-xs text-slate-500">{tagline}</p>

              <div className="mt-4 flex items-baseline gap-1">
                <span className="text-4xl font-bold tracking-tight text-slate-900">
                  {formatPrice(currency, amount)}
                </span>
                <span className="text-sm text-slate-500">
                  / {unit === "month" ? t("perMonth") : t("perYear")}
                </span>
              </div>

              {showSave ? (
                <p className="mt-1 text-sm font-semibold text-emerald-600">
                  {t("saveMonths")}
                </p>
              ) : null}

              <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-600">
                {features.map((feature, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <p className="mt-4 border-t border-slate-100 pt-4 text-xs font-semibold text-slate-700">
                {quota}
              </p>

              {plan.id === "free" && freeTierEnabled ? (
                <p className="mt-2 text-xs text-slate-500">
                  {t("plans.free.signInNote")}
                </p>
              ) : null}

              <div className="mt-4">
                {plan.id === "free" ? (
                  <Link
                    href={localizedPath(locale, "/")}
                    data-plausible-click="pricing_plan_free"
                    data-plausible-section="pricing_plans"
                    className="block w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
                  >
                    {cta}
                  </Link>
                ) : checkoutSku ? (
                  <BillingCheckoutButton
                    sku={checkoutSku}
                    label={cta}
                    currency={currency}
                    className="block w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                  />
                ) : (
                  <button
                    type="button"
                    disabled
                    className="block w-full cursor-not-allowed rounded-xl bg-slate-200 px-4 py-2.5 text-center text-sm font-semibold text-slate-500"
                  >
                    {t("yearlyComingSoon")}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type PlanKey = "plus" | "pro" | "team" | "free";
type TranslationFn = ReturnType<typeof useTranslations<"pricing">>;

function getPlanFeatures(
  planKey: PlanKey,
  t: TranslationFn,
  freeTierEnabled: boolean,
): string[] {
  switch (planKey) {
    case "plus":
      return [
        t("plans.plus.feature1"),
        t("plans.plus.feature2"),
        t("plans.plus.feature3"),
      ];
    case "pro":
      return [
        t("plans.pro.feature1"),
        t("plans.pro.feature2"),
        t("plans.pro.feature3"),
      ];
    case "team":
      return [
        t("plans.team.feature1"),
        t("plans.team.feature2"),
        t("plans.team.feature3"),
      ];
    case "free":
      return [
        t("plans.free.feature1"),
        t("plans.free.feature2"),
        t("plans.free.feature3"),
        t("plans.free.feature4"),
        t("plans.free.feature5"),
        t("plans.free.feature6"),
      ];
  }
}

function getPlanQuota(
  planKey: PlanKey,
  t: TranslationFn,
  freeTierEnabled: boolean,
): string {
  switch (planKey) {
    case "plus":
      return t("plans.plus.quota", { count: PLAN_LIMITS.plus.monthlyCredits.toLocaleString("en-US") });
    case "pro":
      return t("plans.pro.quota", { count: PLAN_LIMITS.pro.monthlyCredits.toLocaleString("en-US") });
    case "team":
      return t("plans.team.quota", { count: PLAN_LIMITS.team.monthlyCredits.toLocaleString("en-US") });
    case "free":
      return t("plans.free.quota");
  }
}
