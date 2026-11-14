"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { pvuvCall, setPvuvExperiment } from "@/lib/pvuv/client";
import { CHATGPT_EXPERIMENT } from "@/lib/experiments/chatgpt";
const exposed = new Set<string>();
export function useChatgptOffer() {
  const [offer, setOffer] = useState<{ eligible: boolean; remaining: number } | null>(null);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const r = await fetch("/api/experiments/chatgpt", { cache: "no-store", signal: AbortSignal.timeout(5000) });
        if (!r.ok) { if (active) setOffer({ eligible: false, remaining: 0 }); return; }
        const data = await r.json(); if (!active) return;
        setOffer({ eligible: data.eligible === true, remaining: Number(data.remaining ?? 0) });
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
        }
      } catch { if (active) setOffer({ eligible: false, remaining: 0 }); }
    }
    void refresh(); window.addEventListener("entitlements-changed", refresh);
    return () => { active = false; window.removeEventListener("entitlements-changed", refresh); };
  }, []);
  return offer;
}
export function ChatgptOfferNotice({ offer }: { offer: ReturnType<typeof useChatgptOffer> }) {
  const t = useTranslations("chatgptOffer");
  if (!offer?.eligible) return null;
  return <aside role="status" className="mx-auto mb-4 max-w-xl rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-950"><p className="font-semibold">{t("title", { remaining: offer.remaining })}</p><p className="mt-1 text-xs leading-relaxed text-indigo-800">{t("details")}</p></aside>;
}
