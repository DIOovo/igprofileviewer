"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CURRENCY_COOKIE_NAME, type Currency } from "@/lib/currency";

const CURRENCY_MAX_AGE = 60 * 60 * 24 * 365; // 1 year in seconds

export default function CurrencySwitcher({
  initialCurrency,
}: {
  initialCurrency: Currency;
}) {
  const router = useRouter();
  const [currency, setCurrency] = useState<Currency>(initialCurrency);

  function select(next: Currency) {
    if (next === currency) return;
    document.cookie = `${CURRENCY_COOKIE_NAME}=${next}; path=/; max-age=${CURRENCY_MAX_AGE}; samesite=lax`;
    setCurrency(next);
    router.refresh();
  }

  return (
    <div
      role="group"
      aria-label="Currency"
      className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
    >
      {(["USD", "EUR"] as const).map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => select(option)}
          data-plausible-click={`pricing_currency_${option.toLowerCase()}`}
          data-plausible-section="pricing_currency"
          aria-pressed={currency === option}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
            currency === option
              ? "bg-indigo-600 text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {option === "USD" ? "$ USD" : "€ EUR"}
        </button>
      ))}
    </div>
  );
}
