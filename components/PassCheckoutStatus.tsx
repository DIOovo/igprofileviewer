"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { ToolReturnTo } from "@/lib/auth/paths";
import {
  PASS_CHECKOUT_CONFIRMATION_KEY,
  parsePassCheckoutConfirmation,
} from "@/lib/billing/pass-checkout-intent";

export default function PassCheckoutStatus({
  intentId,
  returnTo,
}: {
  intentId?: string;
  returnTo: ToolReturnTo;
}) {
  const t = useTranslations("billingStatus");
  const [confirmedPasses, setConfirmedPasses] = useState<number | null>(null);

  useEffect(() => {
    if (!intentId) return;
    let confirmation: ReturnType<typeof parsePassCheckoutConfirmation>;
    try {
      confirmation = parsePassCheckoutConfirmation(
        sessionStorage.getItem(PASS_CHECKOUT_CONFIRMATION_KEY),
      );
    } catch {
      return;
    }
    if (
      !confirmation
      || confirmation.intentId !== intentId
      || confirmation.passesBefore === null
    ) return;

    let stopped = false;
    let checks = 0;
    const check = async () => {
      checks += 1;
      try {
        const response = await fetch("/api/account/balance", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json() as { passesRemaining?: unknown };
        if (stopped) return;
        if (
          typeof data.passesRemaining === "number"
          && data.passesRemaining > confirmation.passesBefore!
        ) {
          stopped = true;
          setConfirmedPasses(data.passesRemaining);
          try {
            sessionStorage.removeItem(PASS_CHECKOUT_CONFIRMATION_KEY);
          } catch {
            // The verified balance remains the source of truth.
          }
          window.dispatchEvent(new Event("entitlements-changed"));
          window.dispatchEvent(new Event("credits-changed"));
        }
      } catch {
        // Keep the conservative pending state while confirmation is unavailable.
      }
    };

    void check();
    const timer = window.setInterval(() => {
      if (stopped || checks >= 10) {
        window.clearInterval(timer);
        return;
      }
      void check();
    }, 2000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [intentId]);

  const confirmed = confirmedPasses !== null;
  return (
    <main className="container-page py-16">
      <div className="mx-auto max-w-lg text-center">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          {confirmed ? t("confirmedTitle") : t("pendingTitle")}
        </h1>
        <p className="mt-4 text-base text-slate-600" role="status">
          {confirmed
            ? t("confirmedDescription", { count: confirmedPasses })
            : t("pendingDescription")}
        </p>
        <Link
          href={returnTo}
          className="mt-7 inline-flex items-center justify-center rounded-xl bg-indigo-600 px-7 py-3 text-base font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
        >
          {t("returnToTool")}
        </Link>
      </div>
    </main>
  );
}
