"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { BillingSku } from "@/lib/billing/products";
import type { Currency } from "@/lib/currency";
import {
  checkoutResumePathForLocale,
  localizedPath,
  normalizeToolReturnTo,
  type ToolReturnTo,
} from "@/lib/auth/paths";
import {
  PASS_CHECKOUT_CONFIRMATION_KEY,
  PASS_CHECKOUT_INTENT_KEY,
  type PassCheckoutConfirmation,
  type PassCheckoutIntent,
} from "@/lib/billing/pass-checkout-intent";
import {
  skuToBilling,
  skuToPlan,
  trackPlausible,
  TRACKING_EVENTS,
  type CheckoutEventSource,
} from "@/lib/tracking";

interface BillingCheckoutButtonProps {
  sku: BillingSku;
  label: string;
  paymentMethodsLabel?: string;
  className?: string;
  currency?: Currency;
  returnTo?: ToolReturnTo;
  source?: CheckoutEventSource;
  onCheckoutStart?: () => void;
}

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

/**
 * Kicks off a purchase for a single SKU. The browser only sends the SKU string;
 * the server resolves the real product ID, requires a signed-in session, and
 * returns the selected provider's checkout URL to `window.location.assign`.
 */
export default function BillingCheckoutButton({
  sku,
  label,
  paymentMethodsLabel,
  className,
  currency,
  returnTo,
  source = "pricing",
  onCheckoutStart,
}: BillingCheckoutButtonProps) {
  const t = useTranslations("pricing");
  const locale = useLocale();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const inFlight = useRef(false);
  const selection = useRef("");
  const intentId = useRef<string | null>(null);
  const openedIntent = useRef<string | null>(null);
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      inFlight.current = false;
      setPending(false);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  async function startCheckout() {
    if (inFlight.current) return;
    inFlight.current = true;
    let navigating = false;
    if (selection.current !== `${sku}:${currency}`) {
      intentId.current = null;
      selection.current = `${sku}:${currency}`;
    }
    setPending(true);
    setFailed(false);
    intentId.current ??= crypto.randomUUID();
    const selectedCurrency = currency ?? "USD";
    const baseProps = {
      locale,
      plan: skuToPlan(sku),
      billing: skuToBilling(sku),
      currency: selectedCurrency,
    };

    // Fire on the click that starts the purchase, not only after success.
    trackPlausible(TRACKING_EVENTS.pricingClick, { ...baseProps, source });
    onCheckoutStart?.();

    const safeReturnTo = normalizeToolReturnTo(
      returnTo ?? window.location.pathname,
      locale,
    );
    const balancePromise = sku === "pass_1" ? readPassBalance() : Promise.resolve(null);
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        signal: AbortSignal.timeout(30_000),
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sku,
          intentId: intentId.current,
          locale,
          ...(currency ? { currency } : {}),
          ...(sku === "pass_1" ? { returnTo: safeReturnTo } : {}),
        }),
      });

      if (!mounted.current) return;
      if (response.status === 401) {
        trackPlausible(TRACKING_EVENTS.loginRequired, baseProps);
        const pendingIntent: PassCheckoutIntent = {
          version: 1,
          sku,
          currency: selectedCurrency,
          intentId: intentId.current,
          returnTo: safeReturnTo,
          createdAt: Date.now(),
        };
        try {
          sessionStorage.setItem(PASS_CHECKOUT_INTENT_KEY, JSON.stringify(pendingIntent));
        } catch {
          setFailed(true);
          return;
        }
        const resumePath = checkoutResumePathForLocale(locale);
        const signInPath = localizedPath(locale, "/auth/sign-in");
        navigating = true;
        window.location.assign(`${signInPath}?returnTo=${encodeURIComponent(resumePath)}`);
        return;
      }

      const data = (await response.json().catch(() => null)) as {
        checkoutUrl?: string;
      } | null;

      if (!mounted.current) return;
      if (!response.ok || typeof data?.checkoutUrl !== "string") {
        // Coarse, non-sensitive categorization: 5xx means the provider failed,
        // 4xx / malformed success bodies are our own configuration problems.
        const errorCategory =
          typeof response.status === "number" && response.status >= 500
            ? "provider_error"
            : "configuration";
        trackPlausible(TRACKING_EVENTS.failed, { ...baseProps, error_category: errorCategory });
        setFailed(true);
        return;
      }

      if (sku === "pass_1") {
        const confirmation: PassCheckoutConfirmation = {
          version: 1,
          intentId: intentId.current,
          passesBefore: await balancePromise,
          returnTo: safeReturnTo,
          createdAt: Date.now(),
        };
        try {
          sessionStorage.setItem(PASS_CHECKOUT_CONFIRMATION_KEY, JSON.stringify(confirmation));
        } catch {
          // Checkout remains valid. The return page will stay in its conservative
          // confirmation state if browser storage is unavailable.
        }
      }

      // The API succeeded and returned a checkout URL — the session was
      // actually created, so only now count the funnel as "opened".
      if (!mounted.current) return;
      if (openedIntent.current !== intentId.current) {
        openedIntent.current = intentId.current;
        trackPlausible(TRACKING_EVENTS.opened, baseProps);
      }
      navigating = true;
      window.location.assign(data.checkoutUrl);
    } catch {
      if (!mounted.current) return;
      trackPlausible(TRACKING_EVENTS.failed, { ...baseProps, error_category: "network" });
      setFailed(true);
    } finally {
      if (!navigating) {
        inFlight.current = false;
        if (mounted.current) setPending(false);
      }
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={startCheckout}
        disabled={pending}
        aria-busy={pending}
        className={className}
      >
        {pending ? t("startingCheckout") : label}
      </button>
      {paymentMethodsLabel ? (
        <button
          type="button"
          onClick={startCheckout}
          disabled={pending}
          aria-label={`${label}: ${paymentMethodsLabel}`}
          className="mt-3 flex min-h-11 w-full items-center justify-center rounded-xl border border-indigo-200 bg-white/80 px-3 py-2 text-center text-xs font-semibold text-indigo-950 transition-colors hover:border-indigo-300 hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
        >
          {paymentMethodsLabel}
        </button>
      ) : null}
      {failed ? (
        <p className="mt-2 text-xs font-medium text-red-600" role="alert">
          {t("checkoutError")}
        </p>
      ) : null}
    </div>
  );
}
