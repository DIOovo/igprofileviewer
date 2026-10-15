"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { BillingSku } from "@/lib/billing/products";
import type { Currency } from "@/lib/currency";

interface BillingCheckoutButtonProps {
  sku: BillingSku;
  label: string;
  className?: string;
  currency?: Currency;
}

/**
 * Kicks off a purchase for a single SKU. The browser only sends the SKU string;
 * the server resolves the real product ID, requires a signed-in session, and
 * returns a Waffo checkout URL to `window.location.assign`.
 */
export default function BillingCheckoutButton({
  sku,
  label,
  className,
  currency,
}: BillingCheckoutButtonProps) {
  const t = useTranslations("pricing");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const intentId = useRef<string | null>(null);

  async function startCheckout() {
    setPending(true);
    setFailed(false);
    intentId.current ??= crypto.randomUUID();
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sku,
          intentId: intentId.current,
          ...(currency ? { currency } : {}),
        }),
      });

      if (response.status === 401) {
        window.location.assign("/auth/sign-in");
        return;
      }

      const data = (await response.json().catch(() => null)) as {
        checkoutUrl?: string;
      } | null;

      if (!response.ok || typeof data?.checkoutUrl !== "string") {
        setFailed(true);
        return;
      }

      window.location.assign(data.checkoutUrl);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={startCheckout}
        disabled={pending}
        className={className}
      >
        {pending ? t("startingCheckout") : label}
      </button>
      {failed ? (
        <p className="mt-2 text-xs font-medium text-red-600" role="alert">
          {t("checkoutError")}
        </p>
      ) : null}
    </div>
  );
}
