"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

export interface EntitlementSummary {
  freeTierEnabled: boolean | null;
  signedIn: boolean;
  creditsRemaining: number | null;
  passesRemaining: number | null;
}

/**
 * Client-side entitlement snapshot used only to short-circuit lookups for users
 * who clearly have no available entitlement while the free tier is off. The
 * server remains the sole authority for reservation and charging.
 */
export function useEntitlementSummary(): EntitlementSummary {
  const { data: session } = authClient.useSession();
  const signedIn = Boolean(session?.user);
  const [freeTierEnabled, setFreeTierEnabled] = useState<boolean | null>(null);
  const [balance, setBalance] = useState<{ creditsRemaining: number; passesRemaining: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/site-features", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled) return;
        setFreeTierEnabled(
          data && typeof data.freeTierEnabled === "boolean" ? data.freeTierEnabled : null,
        );
      })
      .catch(() => {
        if (!cancelled) setFreeTierEnabled(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!signedIn) {
      setBalance(null);
      return;
    }
    let cancelled = false;
    fetch("/api/account/balance", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled) return;
        setBalance(
          data && typeof data.creditsRemaining === "number" && typeof data.passesRemaining === "number"
            ? { creditsRemaining: data.creditsRemaining, passesRemaining: data.passesRemaining }
            : null,
        );
      })
      .catch(() => {
        if (!cancelled) setBalance(null);
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  return {
    freeTierEnabled,
    signedIn,
    creditsRemaining: balance?.creditsRemaining ?? null,
    passesRemaining: balance?.passesRemaining ?? null,
  };
}

/**
 * Returns true only when the current user clearly has no entitlement and the
 * free tier is disabled. Conservative: incomplete or failed checks never block,
 * so the existing server-side reservation/charging keeps deciding the outcome.
 */
export function isEntitlementMissing(summary: EntitlementSummary): boolean {
  if (summary.freeTierEnabled === null) return false;
  if (summary.freeTierEnabled) return false;
  if (!summary.signedIn) return true;
  if (summary.creditsRemaining === null || summary.passesRemaining === null) return false;
  return summary.creditsRemaining <= 0 && summary.passesRemaining <= 0;
}