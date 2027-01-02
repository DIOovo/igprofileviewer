"use client";

import { useLocale, useTranslations } from "next-intl";
import { useAccountBalance } from "./useEntitlementGate";
import type { Currency } from "@/lib/currency";
import QuotaUpgradeLink from "./QuotaUpgradeLink";

const actionClass = "inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60";

export default function ProfileFreeLookupNotice({
  currency,
  siteBudgetReached,
  code,
  freeResetsAt,
  signedIn,
  verificationReady,
  onSignIn,
  onUseCredit,
}: {
  currency: Currency;
  siteBudgetReached: boolean;
  code: string;
  freeResetsAt?: string;
  signedIn: boolean;
  verificationReady: boolean;
  onSignIn: () => void;
  onUseCredit: () => void;
}) {
  const t = useTranslations("heroSearch");
  const locale = useLocale();
  const balance = useAccountBalance(signedIn);
  const time = freeResetsAt ? Date.parse(freeResetsAt) : NaN;

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center">
      <div role="status" className="text-sm text-amber-900">
        <p className="font-semibold">{t(siteBudgetReached ? "freeBudgetUsed" : "freeUsed")}</p>
        {Number.isFinite(time) && (
          <p className="mt-1">{t("freeResetAt", {
            time: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(time),
          })}</p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
        <QuotaUpgradeLink tool="profile" code={code} currency={currency} />
        {signedIn && balance && balance.creditsRemaining > 0 ? (
          <button type="button" onClick={onUseCredit} disabled={!verificationReady} className={actionClass}>
            {t("useOneCredit")}
          </button>
        ) : null}
        {!signedIn && (
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-amber-300 px-4 py-2 text-sm font-semibold text-amber-950"
          >
            {t("signIn")}
          </button>
        )}
      </div>
    </div>
  );
}
