"use client";

import { useState } from "react";
import type { BillingSku } from "@/lib/billing/products";

interface BillingCheckoutButtonProps {
  sku: BillingSku;
  label: string;
  className?: string;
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
}: BillingCheckoutButtonProps) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function startCheckout() {
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sku }),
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
        {pending ? "Starting…" : label}
      </button>
      {failed ? (
        <p className="mt-2 text-xs font-medium text-red-600" role="alert">
          We couldn&apos;t start checkout. Please try again.
        </p>
      ) : null}
    </div>
  );
}