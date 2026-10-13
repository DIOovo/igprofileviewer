"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { PLANS, type BillingPeriod, type PricingPlan } from "@/lib/pricing";
import { skuForPlan } from "@/lib/billing/products";
import BillingCheckoutButton from "@/components/BillingCheckoutButton";

function getPrice(plan: PricingPlan, period: BillingPeriod) {
  if (plan.id === "free") {
    return { amount: 0, unit: period === "yearly" ? "year" : "month" };
  }
  if (period === "yearly" && plan.yearlyPrice !== null) {
    return { amount: plan.yearlyPrice, unit: "year" };
  }
  return { amount: plan.monthlyPrice, unit: "month" };
}

export default function PricingPlans({ freeTierEnabled = true }: { freeTierEnabled?: boolean } = {}) {
  const [period, setPeriod] = useState<BillingPeriod>("monthly");

  const visiblePlans = freeTierEnabled ? PLANS : PLANS.filter((plan) => plan.id !== "free");

  return (
    <div>
      <div className="flex justify-center">
        <div
          role="group"
          aria-label="Billing period"
          className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
        >
          {(["monthly", "yearly"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setPeriod(option)}
              aria-pressed={period === option}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                period === option
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {option === "monthly" ? "Monthly" : "Yearly"}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {visiblePlans.map((plan) => {
          const { amount, unit } = getPrice(plan, period);
          const checkoutSku = plan.id === "free" ? null : skuForPlan(plan.id, period);
          const showSave =
            period === "yearly" && plan.yearlyPrice !== null && plan.id !== "free";

          return (
            <div
              key={plan.id}
              className={`relative flex flex-col rounded-2xl border bg-white p-6 shadow-sm ${
                plan.badge ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200"
              }`}
            >
              <div className="flex h-6 items-center">
                {plan.badge ? (
                  <span className="inline-flex rounded-full bg-indigo-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                    {plan.badge}
                  </span>
                ) : null}
              </div>

              <h3 className="mt-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                {plan.name}
              </h3>
              <p className="mt-1 text-xs text-slate-500">{plan.tagline}</p>

              <div className="mt-4 flex items-baseline gap-1">
                <span className="text-4xl font-bold tracking-tight text-slate-900">
                  ${amount}
                </span>
                <span className="text-sm text-slate-500">/ {unit}</span>
              </div>

              {showSave ? (
                <p className="mt-1 text-sm font-semibold text-emerald-600">
                  Save 2 months
                </p>
              ) : null}

              <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-600">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <p className="mt-4 border-t border-slate-100 pt-4 text-xs font-semibold text-slate-700">
                {plan.quota}
              </p>

              <div className="mt-4">
                {plan.id === "free" ? (
                  <Link
                    href="/#search"
                    className="block w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
                  >
                    {plan.cta}
                  </Link>
                ) : checkoutSku ? (
                  <BillingCheckoutButton
                    sku={checkoutSku}
                    label={plan.cta}
                    className="block w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                  />
                ) : (
                  <button
                    type="button"
                    disabled
                    className="block w-full cursor-not-allowed rounded-xl bg-slate-200 px-4 py-2.5 text-center text-sm font-semibold text-slate-500"
                  >
                    Yearly checkout coming soon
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
