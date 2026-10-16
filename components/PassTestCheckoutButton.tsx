"use client";

import { useRef, useState } from "react";

export default function PassTestCheckoutButton({
  currency,
  locale,
}: {
  currency: string;
  locale: string;
}) {
  const intentId = useRef<string | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function startCheckout() {
    intentId.current ??= crypto.randomUUID();
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/billing/pass-test/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ intentId: intentId.current, currency, locale }),
      });
      const payload = await response.json().catch(() => null) as {
        checkoutUrl?: string;
        error?: { code?: string };
      } | null;
      if (!response.ok || !payload?.checkoutUrl) {
        setMessage(payload?.error?.code ?? "PASS_TEST_CHECKOUT_FAILED");
        return;
      }
      window.location.assign(payload.checkoutUrl);
    } catch {
      setMessage("PASS_TEST_CHECKOUT_FAILED");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={startCheckout}
        className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
      >
        {pending ? "Creating Checkout…" : "Test Waffo Checkout"}
      </button>
      {message ? <p role="alert" className="mt-2 text-sm text-red-600">{message}</p> : null}
    </div>
  );
}
