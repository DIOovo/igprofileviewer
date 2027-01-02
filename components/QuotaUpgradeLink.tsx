"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { localizedPath } from "@/lib/auth/paths";
import { isFreeLookupQuotaCode, isSiteLookupBudgetCode } from "@/lib/analytics/lookup-quota";
import { getLookupCreditOffer } from "@/lib/billing/lookup-credit-offer";
import type { Currency } from "@/lib/currency";
import type { PaidViewerTool } from "@/lib/entitlements/viewer-costs";
import { TRACKING_EVENTS, trackPlausible } from "@/lib/tracking";
import BillingCheckoutButton from "./BillingCheckoutButton";
import ProfileActionDialog from "./ProfileActionDialog";

const actionClass = "inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700";

export default function QuotaUpgradeLink({ tool, code, currency }: {
  tool: PaidViewerTool;
  code: string;
  currency: Currency;
}) {
  const locale = useLocale();
  const common = useTranslations("common");
  const t = useTranslations("lookupCreditOffer");
  const pricingPath = localizedPath(locale, "/pricing");
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const freeQuota = isFreeLookupQuotaCode(code);
  const dialogOpen = freeQuota && openedFor === code;

  const showedOffer = useRef(false);
  useEffect(() => {
    if (!freeQuota || showedOffer.current) return;
    const key = `scaninsta:lookup-credit-offer:${tool}`;
    const day = new Date().toISOString().slice(0, 10);
    try {
      if (sessionStorage.getItem(key) === day) return;
      sessionStorage.setItem(key, day);
    } catch {
      // Keep the offer usable when browser storage is blocked.
    }
    showedOffer.current = true;
    setOpenedFor(code);
    trackPlausible(TRACKING_EVENTS.quotaUpgradeShown, { tool, error_code: code, locale });
  }, [freeQuota, tool, code, locale]);

  function trackUpgrade() {
    trackPlausible(TRACKING_EVENTS.quotaUpgradeClicked, { tool, error_code: code, locale });
  }

  function dismiss() {
    setOpenedFor(null);
  }

  const offer = getLookupCreditOffer(tool, currency);
  return (
    <>
      <Link href={pricingPath} onClick={trackUpgrade} className={actionClass}>
        {common("upgradeToContinue")}
      </Link>
      {dialogOpen && (
        <ProfileActionDialog title={t(isSiteLookupBudgetCode(code) ? "siteBudgetTitle" : "title")}
          description={t("description")} closeLabel={t("close")} onClose={dismiss}>
          <div className="mt-5 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-4">
            <p className="text-base font-bold text-indigo-950">
              {t("value", { price: offer.price, lookups: t(`allowance.${tool}`, { count: offer.count }) })}
            </p>
            <p className="mt-2 text-sm text-slate-700">{t("terms", { credits: offer.credits, months: offer.validityMonths })}</p>
          </div>
          <div className="mt-4 space-y-3">
            <BillingCheckoutButton sku={offer.sku} label={t("buy", { price: offer.price })} currency={currency}
              source="quota_offer" onCheckoutStart={trackUpgrade} className={`${actionClass} w-full disabled:opacity-60`} />
            <Link href={`${pricingPath}#credit-packs`} onClick={() => { trackUpgrade(); dismiss(); }}
              className="inline-flex min-h-11 w-full items-center justify-center text-center text-sm font-semibold text-indigo-700 hover:underline">
              {t("compare")}
            </Link>
          </div>
        </ProfileActionDialog>
      )}
    </>
  );
}
