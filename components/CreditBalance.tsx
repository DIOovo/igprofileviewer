"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth/client";

function CoinIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" fill="#F59E0B" />
      <circle cx="12" cy="12" r="10" fill="url(#coin-shine)" />
      <circle cx="12" cy="12" r="8.5" stroke="#D97706" strokeWidth="0.8" fill="none" />
      <text
        x="12"
        y="12"
        textAnchor="middle"
        dominantBaseline="central"
        fill="#92400E"
        fontSize="10"
        fontWeight="bold"
        fontFamily="system-ui, sans-serif"
      >
        C
      </text>
      <defs>
        <linearGradient id="coin-shine" x1="6" y1="4" x2="18" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FCD34D" stopOpacity="0.6" />
          <stop offset="1" stopColor="#F59E0B" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export default function CreditBalance() {
  const t = useTranslations("creditBalance");
  const { data: session, isPending } = authClient.useSession();
  const [credits, setCredits] = useState<number | null>(null);
  const [error, setError] = useState(false);

  const fetchBalance = useCallback(async () => {
    try {
      const res = await fetch("/api/account/balance", { cache: "no-store" });
      if (!res.ok) {
        setError(true);
        return;
      }
      const data = await res.json();
      setCredits(data.creditsRemaining);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    if (!session?.user) {
      setCredits(null);
      setError(false);
      return;
    }
    fetchBalance();

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchBalance();
      }
    };
    const onCreditsChanged = () => fetchBalance();

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("credits-changed", onCreditsChanged);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("credits-changed", onCreditsChanged);
    };
  }, [session?.user, fetchBalance]);

  if (isPending || !session?.user) {
    return null;
  }

  if (error) {
    return null;
  }

  if (credits === null) {
    return (
      <Link
        href="/account"
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1.5 text-sm font-medium text-amber-700 transition-colors hover:bg-amber-100"
        aria-label={t("credits")}
      >
        <CoinIcon className="h-5 w-5 shrink-0" />
        <span className="inline-block h-3.5 w-8 animate-pulse rounded bg-amber-200" />
      </Link>
    );
  }

  return (
    <Link
      href="/account"
      className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1.5 text-sm font-semibold text-amber-800 transition-colors hover:bg-amber-100"
      aria-label={t("remaining", { count: credits })}
    >
      <CoinIcon className="h-5 w-5 shrink-0" />
      <span>{credits.toLocaleString("en-US")}</span>
    </Link>
  );
}
