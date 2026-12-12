"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { pvuvCall, setPvuvExperiment } from "@/lib/pvuv/client";
import { CHATGPT_EXPERIMENT } from "@/lib/experiments/chatgpt";
const exposed = new Set<string>();
export function useChatgptOffer(tool?: "profile") {
  const [offer, setOffer] = useState<{ eligible: boolean; remaining: number | null; source?: "chrome" } | null>(null);
  useEffect(() => {
    let active = true, sequence = 0;
    const eligibilityUrl = tool === "profile" ? "/api/experiments/chatgpt?eligibility=1&tool=profile" : "/api/experiments/chatgpt?eligibility=1";
    async function refresh() {
      const current = ++sequence;
      try {
        const r = await fetch(eligibilityUrl, { cache: "no-store", signal: AbortSignal.timeout(5000) });
        if (!r.ok) { if (active && current === sequence) setOffer({ eligible: false, remaining: 0 }); return; }
        const data = await r.json(); if (!active || current !== sequence) return;
        if (data.eligible && data.source === "chrome") {
          setOffer({ eligible: true, remaining: Number(data.remaining), source: "chrome" });
          return;
        }
        setOffer({ eligible: data.eligible === true, remaining: data.remaining == null ? null : Number(data.remaining) });
        if (data.eligible) {
          setPvuvExperiment(CHATGPT_EXPERIMENT, "three_free", data.source === "safari" ? "safari" : "chatgpt");
          const key = `${CHATGPT_EXPERIMENT}:${data.source ?? "chatgpt"}:${new Date().toISOString().slice(0, 10)}`;
          let seen = exposed.has(key);
          try { seen ||= localStorage.getItem(key) === "seen"; } catch {}
          if (!seen) {
            pvuvCall("event", "exposure", { experiment: CHATGPT_EXPERIMENT, variant: "three_free", offer_source: data.source ?? "chatgpt" });
            exposed.add(key);
            try { localStorage.setItem(key, "seen"); } catch {}
          }
          // Eligibility must not wait for a cold Redis connection. Quota remains
          // server-enforced; update the displayed count independently.
          try {
            const quotaResponse = await fetch("/api/experiments/chatgpt", { cache: "no-store", signal: AbortSignal.timeout(15000) });
            const quota = await quotaResponse.json();
            if (active && current === sequence && quotaResponse.ok && quota.eligible) setOffer({ eligible: true, remaining: Number(quota.remaining) });
          } catch { /* Keep the verified welcome offer while quota display is unavailable. */ }
        }
      } catch { if (active && current === sequence) setOffer({ eligible: false, remaining: 0 }); }
    }
    void refresh(); window.addEventListener("entitlements-changed", refresh);
    return () => { active = false; sequence++; window.removeEventListener("entitlements-changed", refresh); };
  }, [tool]);
  return offer;
}
export function ChatgptOfferNotice({ offer }: { offer: ReturnType<typeof useChatgptOffer> }) {
  const t = useTranslations("chatgptOffer");
  if (!offer?.eligible) return null;
  if (offer.source === "chrome") {
    return (
      <aside role="status" className="mx-auto mb-4 max-w-xl rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-950">
        <p className="font-semibold">{t(offer.remaining === 0 ? "chromeUsed" : "chromeAvailable")}</p>
        <p className="mt-1 text-xs leading-relaxed text-indigo-800">{t("chromeDetails")}</p>
      </aside>
    );
  }
  return <aside role="status" className="mx-auto mb-4 max-w-xl rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-950"><p className="font-semibold">{offer.remaining === null ? t("titleUnknown") : t("title", { remaining: offer.remaining })}</p><p className="mt-1 text-xs leading-relaxed text-indigo-800">{t("details")}</p></aside>;
}
