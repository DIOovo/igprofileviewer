"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";
import ProfileActionDialog from "./ProfileActionDialog";
import ProfileMonitorCheckoutButton from "./ProfileMonitorCheckoutButton";

export default function ProfileMonitorTrialOffer() {
  const t = useTranslations("profileMonitoring");
  const tDialog = useTranslations("profileMonitorWaitlist");
  const { data } = authClient.useSession();
  const sessionId = data?.session?.id;
  const [offer, setOffer] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId || !data?.user.emailVerified) return;
    const key = `scaninsta:monitor-offer:${sessionId}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
    } catch {
      // Web storage may be disabled. The card still works for this page.
    }
    const controller = new AbortController();
    void fetch("/api/profile-monitor/manage", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "status" }),
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) return;
      const status = await response.json();
      if (!controller.signal.aborted && status.state === "trialExpired" && !status.hasSubscription) {
        setOffer(sessionId);
        try {
          window.sessionStorage.setItem(key, "1");
        } catch {
          // The page state prevents reopening a dismissed card on this mount.
        }
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [sessionId, data?.user.emailVerified]);

  if (!offer || offer !== sessionId) return null;
  return (
    <ProfileActionDialog title={t("trialOfferTitle")} description={t("trialOfferDescription")}
      closeLabel={tDialog("close")} onClose={() => setOffer(null)}>
      <div className="mt-5 space-y-3">
        <ProfileMonitorCheckoutButton />
        <p className="text-sm text-slate-700">{t("subscriptionTerms")}</p>
      </div>
    </ProfileActionDialog>
  );
}
