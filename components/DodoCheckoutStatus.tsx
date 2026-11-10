"use client";
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { localizedPath } from "@/lib/auth/paths";

export default function DodoCheckoutStatus({ intentId }: { intentId?: string }) {
  const t = useTranslations("billingStatus");
  const locale = useLocale();
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    if (!intentId || !/^[0-9a-f-]{36}$/i.test(intentId)) return;
    let stopped = false;
    let checks = 0;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      checks++;
      try {
        const response = await fetch(`/api/billing/dodo/status?${new URLSearchParams({ intentId })}`, { cache: "no-store" });
        const result = response.ok ? await response.json() : null;
        if (!stopped && result?.confirmed === true) {
          setConfirmed(true);
          window.dispatchEvent(new Event("entitlements-changed"));
          window.dispatchEvent(new Event("credits-changed"));
          return;
        }
      } catch { /* Stay pending; a redirect never proves payment. */ }
      if (!stopped && checks < 20) timer = setTimeout(check, 3000);
    };
    void check();
    return () => { stopped = true; clearTimeout(timer); };
  }, [intentId]);
  return (
    <main className="container-page py-16">
      <div className="mx-auto max-w-lg text-center">
        <h1 className="text-3xl font-bold">{confirmed ? t("paymentConfirmedTitle") : t("pendingTitle")}</h1>
        <p className="mt-4 text-slate-600" role="status">{confirmed ? t("paymentConfirmedDescription") : t("paymentPendingDescription")}</p>
        <Link className="mt-7 inline-flex rounded-xl bg-indigo-600 px-7 py-3 font-semibold text-white" href={localizedPath(locale, "/account")}>{t("viewAccount")}</Link>
      </div>
    </main>
  );
}
