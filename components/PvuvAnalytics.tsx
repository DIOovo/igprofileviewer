"use client";
import Script from "next/script";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import { authClient } from "@/lib/auth/client";
import { pvuvCall, setPvuvExcluded, trackPvuv } from "@/lib/pvuv/client";

const identities = new Map<string, Promise<{ userId?: string; excluded?: boolean }>>();

export default function PvuvAnalytics({ release }: { release?: string }) {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user?.id;
  const path = usePathname();
  const locale = useLocale();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (isPending || !ready) return;
    if (!userId) { setPvuvExcluded(false); identities.clear(); return; }
    let active = true;
    let promise = identities.get(userId);
    if (!promise) {
      promise = fetch("/api/analytics/identity", { method: "POST", cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error("identity unavailable");
          return response.json();
        });
      identities.set(userId, promise);
    }
    promise.then((identity) => {
      if (!active) return;
      setPvuvExcluded(identity.excluded === true);
      if (identity.userId && !identity.excluded) pvuvCall("identify", identity.userId);
    }).catch(() => { identities.delete(userId); });
    return () => { active = false; };
  }, [userId, isPending, ready]);

  useEffect(() => {
    if (/^\/(?:de\/|fr\/|es\/|pt-br\/)?pricing\/?$/.test(path)) {
      trackPvuv("pricing_view", { locale });
    }
  }, [path, locale]);

  return <Script defer src="https://www.pvuv.ai/f.js" data-site="Nii4tPaP"
    data-api="https://in.pvuv.ai" data-release={release} strategy="afterInteractive" onReady={() => setReady(true)} />;
}
