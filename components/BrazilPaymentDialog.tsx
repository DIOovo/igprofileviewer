"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { Currency } from "@/lib/currency";
import { trackPvuv } from "@/lib/pvuv/client";
import ProfileActionDialog from "./ProfileActionDialog";

const NOTICE_KEY = "scaninsta:brazil-payment-dialog";
const METHODS = ["Pix", "Boleto", "Mercado Pago", "PicPay"] as const;

export default function BrazilPaymentDialog({ currency }: { currency: Currency }) {
  const t = useTranslations("pricing");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(NOTICE_KEY)) return;
      sessionStorage.setItem(NOTICE_KEY, "1");
    } catch {
      // Keep the notice available when storage is blocked.
    }
    setOpen(true);
    trackPvuv("brazil_payment_methods_shown");
  }, []);

  if (!open) return null;
  const jumpTarget = currency === "USD" ? "#credit-packs" : "#subscriptions";
  return (
    <ProfileActionDialog title={t("brazilPaymentsTitle")} description={t("brazilPaymentsDescription")}
      closeLabel={t("brazilPaymentsClose")} onClose={() => setOpen(false)}>
      <ul aria-label={t("brazilPaymentsMethods")} className="mt-4 grid grid-cols-2 gap-2">
        {METHODS.map((method) => (
          <li key={method} className="rounded-lg bg-emerald-50 px-3 py-2 text-center text-sm font-semibold text-emerald-950">
            {method}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm leading-5 text-slate-600">{t("brazilPaymentsEligibility")}</p>
      <a href={jumpTarget} onClick={() => setOpen(false)}
        data-plausible-click="brazil_payment_packs_click" data-plausible-section="pricing_brazil_payments"
        className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700">
        {t(currency === "USD" ? "brazilPaymentsViewPacks" : "brazilPaymentsChooseUsd")}
      </a>
    </ProfileActionDialog>
  );
}
