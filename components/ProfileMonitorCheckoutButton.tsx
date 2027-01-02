"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { profileMonitorSetupPath, profileMonitorSignInPath } from "@/lib/auth/paths";

export default function ProfileMonitorCheckoutButton() {
  const t = useTranslations("profileMonitoring");
  const locale = useLocale();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"checkoutPending" | "checkoutError" | null>(null);

  async function checkout() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/profile-monitor/checkout", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale }),
      });
      const result = await response.json();
      if (response.ok && result.state === "checkout" && typeof result.checkoutUrl === "string") {
        window.location.assign(result.checkoutUrl);
        return;
      }
      if (response.ok && result.state === "manage") {
        window.location.assign(profileMonitorSetupPath(locale));
        return;
      }
      if (response.status === 401) {
        window.location.assign(profileMonitorSignInPath(locale));
        return;
      }
      setError(response.status === 409 ? "checkoutPending" : "checkoutError");
    } catch {
      setError("checkoutError");
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  return (
    <>
      <button type="button" onClick={checkout} disabled={busy}
        data-plausible-click="monitor_subscribe_click"
        className="min-h-11 w-full rounded-lg bg-indigo-700 px-4 font-semibold text-white disabled:opacity-60">
        {t(busy ? "loading" : "subscribe", { price: "US$5.99" })}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{t(error)}</p>}
    </>
  );
}
