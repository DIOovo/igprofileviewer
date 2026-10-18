"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { localizedPath, normalizeToolReturnTo } from "@/lib/auth/paths";
import {
  PASS_CHECKOUT_CONFIRMATION_KEY,
  PASS_CHECKOUT_INTENT_KEY,
  parsePassCheckoutIntent,
  type PassCheckoutConfirmation,
} from "@/lib/billing/pass-checkout-intent";

type ResumeState = "starting" | "missing" | "failed";

async function readPassBalance(): Promise<number | null> {
  try {
    const response = await fetch("/api/account/balance", { cache: "no-store" });
    if (!response.ok) return null;
    const data = await response.json() as { passesRemaining?: unknown };
    return typeof data.passesRemaining === "number" ? data.passesRemaining : null;
  } catch {
    return null;
  }
}

export default function PassCheckoutResume() {
  const locale = useLocale();
  const t = useTranslations("billingStatus");
  const started = useRef(false);
  const [state, setState] = useState<ResumeState>("starting");

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    let intent: ReturnType<typeof parsePassCheckoutIntent>;
    try {
      intent = parsePassCheckoutIntent(sessionStorage.getItem(PASS_CHECKOUT_INTENT_KEY));
      sessionStorage.removeItem(PASS_CHECKOUT_INTENT_KEY);
    } catch {
      setState("missing");
      return;
    }
    if (!intent) {
      setState("missing");
      return;
    }

    const returnTo = normalizeToolReturnTo(intent.returnTo, locale);
    void (async () => {
      const passesBefore = await readPassBalance();
      try {
        const response = await fetch("/api/billing/checkout", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            sku: "pass_1",
            intentId: intent.intentId,
            currency: intent.currency,
            returnTo,
          }),
        });
        const data = await response.json().catch(() => null) as { checkoutUrl?: unknown } | null;
        if (!response.ok || typeof data?.checkoutUrl !== "string") {
          setState("failed");
          return;
        }
        const confirmation: PassCheckoutConfirmation = {
          version: 1,
          intentId: intent.intentId,
          passesBefore,
          returnTo,
          createdAt: Date.now(),
        };
        try {
          sessionStorage.setItem(PASS_CHECKOUT_CONFIRMATION_KEY, JSON.stringify(confirmation));
        } catch {
          // The checkout can continue; the success page will remain conservative.
        }
        window.location.assign(data.checkoutUrl);
      } catch {
        setState("failed");
      }
    })();
  }, [locale]);

  return (
    <main className="container-page py-16">
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {state === "starting" ? t("resumeTitle") : t("resumeStoppedTitle")}
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600" role={state === "failed" ? "alert" : undefined}>
          {state === "starting"
            ? t("resumeStarting")
            : state === "missing"
              ? t("resumeMissing")
              : t("resumeFailed")}
        </p>
        {state !== "starting" ? (
          <Link
            href={`${localizedPath(locale, "/pricing")}#one-time-pass`}
            className="mt-6 inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            {t("backToPass")}
          </Link>
        ) : null}
      </div>
    </main>
  );
}
