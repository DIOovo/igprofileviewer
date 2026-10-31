"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { authClient } from "@/lib/auth/client";
import { localizedPath, normalizeToolReturnTo } from "@/lib/auth/paths";
import { formatBillingPrice, type Currency } from "@/lib/currency";
import type { PaymentMethod } from "@/lib/entitlements/payment-method";
import BillingCheckoutButton from "./BillingCheckoutButton";

export default function PaymentMethodChoice({
  value,
  onChange,
  currency,
  directPassCheckout = false,
  hideTryOnce = false,
}: {
  value: PaymentMethod;
  onChange: (value: PaymentMethod) => void;
  currency: Currency;
  directPassCheckout?: boolean;
  hideTryOnce?: boolean;
}) {
  const t = useTranslations("oneTimePass");
  const locale = useLocale();
  const pathname = usePathname();
  const { data: session } = authClient.useSession();
  const [passes, setPasses] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    if (!session?.user) {
      setPasses(null);
      onChange("credits");
      return;
    }
    const response = await fetch("/api/account/balance", { cache: "no-store" }).catch(() => null);
    if (!response?.ok) return;
    const body = await response.json() as { passesRemaining?: unknown };
    const next = typeof body.passesRemaining === "number" ? body.passesRemaining : 0;
    setPasses(next);
    if (next < 1) onChange("credits");
  }, [onChange, session?.user]);

  useEffect(() => {
    void refresh();
    window.addEventListener("entitlements-changed", refresh);
    return () => window.removeEventListener("entitlements-changed", refresh);
  }, [refresh]);

  if (passes && passes > 0) {
    return (
      <fieldset className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-left">
        <legend className="px-1 text-xs font-semibold text-slate-700">{t("paymentLegend")}</legend>
        <div className="flex flex-wrap gap-4 text-sm text-slate-700">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input type="radio" name="payment-method" checked={value === "credits"} onChange={() => onChange("credits")} />
            {t("useCredits")}
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input type="radio" name="payment-method" checked={value === "pass"} onChange={() => onChange("pass")} />
            {t("usePass", { count: passes })}
          </label>
        </div>
      </fieldset>
    );
  }

  if (directPassCheckout) {
    return (
      <div className="mt-3">
        <BillingCheckoutButton
          sku="pass_1"
          currency={currency}
          returnTo={normalizeToolReturnTo(pathname, locale)}
          label={t("tryOnce", { price: formatBillingPrice("pass_1", currency) })}
          paymentMethodsLabel={t("paymentMethods")}
          className="block w-full rounded-xl bg-indigo-600 px-4 py-3 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        />
      </div>
    );
  }

  if (hideTryOnce) {
    return null;
  }

  return (
    <p className="mt-3 text-center text-sm text-slate-500">
      <Link
        href={`${localizedPath(locale, "/pricing")}?returnTo=${encodeURIComponent(
          normalizeToolReturnTo(pathname, locale),
        )}#one-time-pass`}
        className="font-semibold text-indigo-600 hover:text-indigo-700"
      >
        {t("tryOnce", { price: formatBillingPrice("pass_1", currency) })}
      </Link>
    </p>
  );
}

export function createPassOperationId(paymentMethod: PaymentMethod): string | undefined {
  return paymentMethod === "pass" ? crypto.randomUUID() : undefined;
}

export function notifyEntitlementsChanged() {
  window.dispatchEvent(new Event("entitlements-changed"));
  window.dispatchEvent(new Event("credits-changed"));
}
