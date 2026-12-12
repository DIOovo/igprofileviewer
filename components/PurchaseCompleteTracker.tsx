"use client";
import { useEffect } from "react";
import { TRACKING_EVENTS, trackPlausible } from "@/lib/tracking";

// One conversion per checkout, not per renewal. The server atomically consumes
// permission before responding: refreshes/remounts/concurrent tabs cannot replay.
// Prefer at-most-once over duplicate conversions. A lost response, closed tab
// or blocked analytics can undercount; do not retry an ambiguous claimed event.
export default function PurchaseCompleteTracker({ provider, intentId }: {
  provider: "dodo" | "waffo"; intentId?: string;
}) {
  useEffect(() => {
    if (!intentId || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(intentId)) return;
    let stopped = false;
    let checks = 0;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      if (stopped) return;
      checks++;
      if (typeof window.plausible === "function") {
        try {
          const response = await fetch("/api/billing/purchase-conversion", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ provider, intentId }), cache: "no-store",
          });
          const result = response.ok ? await response.json() : null;
          // If a Strict Mode cleanup happened during the request, still send
          // the granted event. It has already been claimed server-side.
          if (result?.state === "ready") {
            trackPlausible(TRACKING_EVENTS.purchaseComplete, result.props);
            return;
          }
          if (result?.state === "already_claimed" || result?.state === "excluded" || response.status === 401 || response.status === 403) return;
        } catch { /* No optimistic purchase event on network failure. */ }
      }
      if (!stopped && checks < 20) timer = setTimeout(check, 3000);
    };
    void check();
    return () => { stopped = true; clearTimeout(timer); };
  }, [provider, intentId]);
  return null;
}
