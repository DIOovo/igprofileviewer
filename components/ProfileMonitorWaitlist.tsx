"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import ProfileActionDialog from "./ProfileActionDialog";
import { profileMonitorSetupPath, profileMonitorSignInPath } from "@/lib/auth/paths";
import { normalizeInstagramUsername } from "@/lib/profile/username";

export default function ProfileMonitorWaitlist({ initialUsername, onClose, trialEnabled }: {
  initialUsername: string;
  trialEnabled: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("profileMonitorWaitlist");
  const tMonitor = useTranslations("profileMonitoring");
  const locale = useLocale();
  const [checking, setChecking] = useState(true);
  const [status, setStatus] = useState<"idle" | "sending" | "registered" | "trialReceived" | "trialCapacity" | "confirmationPending" | "invalidUsername" | "error">("idle");

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setChecking(false);
    }, 4_000);
    void fetch("/api/profile-monitor/manage", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "status" }),
      signal: controller.signal,
    }).then((response) => {
      if (!controller.signal.aborted && response.ok) {
        window.location.assign(profileMonitorSetupPath(locale));
      }
    }).catch(() => {}).finally(() => {
      window.clearTimeout(timeout);
      if (!controller.signal.aborted) setChecking(false);
    });
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [locale]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;
    const form = new FormData(event.currentTarget);
    const username = normalizeInstagramUsername(form.get("username"));
    if (!username) {
      setStatus("invalidUsername");
      return;
    }
    setStatus("sending");
    try {
      const response = await fetch("/api/profile-monitor/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email: form.get("email"), consent: form.get("consent") === "on", locale }),
      });
      if (trialEnabled && response.status === 429) {
        const result = await response.json();
        if (result.status === "trial_capacity") {
          setStatus("trialCapacity");
          return;
        }
      }
      if (trialEnabled && response.ok) {
        const result = await response.json();
        if (result.status === "trial_received") {
          setStatus("trialReceived");
          return;
        }
      }
      setStatus(response.status === 202 ? "confirmationPending" : response.ok ? "registered" : "error");
    } catch {
      setStatus("error");
    }
  }

  return (
    <ProfileActionDialog title={t(trialEnabled ? "trialTitle" : "title")} description={t(trialEnabled ? "trialDescription" : "description")} closeLabel={t("close")} onClose={onClose} busy={status === "sending"}>
      {checking ? <p role="status" className="mt-4 text-sm">{tMonitor("loading")}</p> : (
        <>
          {status !== "trialReceived" && (
            <a className="mt-4 inline-block text-sm font-semibold text-indigo-700 underline"
              href={profileMonitorSignInPath(locale)}>{tMonitor(trialEnabled ? "signIn" : "approvedSignIn")}</a>
          )}
          {status === "trialReceived" ? (
            <div className="mt-4 space-y-3">
              <p role="status" className="text-sm font-medium text-emerald-800">{t("trialReceived")}</p>
              <a className="flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-4 font-semibold text-white hover:bg-indigo-700"
                href={profileMonitorSignInPath(locale)}>{tMonitor("manageMonitoring")}</a>
            </div>
          ) : status === "registered" ? <p role="status" className="mt-4 text-sm font-medium text-emerald-800">{t("success")}</p> : (
            <form className="mt-4 space-y-3" onSubmit={submit}>
              <label className="block text-sm font-medium">
                {tMonitor("username")}
                <input name="username" required maxLength={200} autoCapitalize="none" spellCheck={false}
                  defaultValue={normalizeInstagramUsername(initialUsername) ?? initialUsername.trim()} placeholder="@username"
                  aria-invalid={status === "invalidUsername"}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5" />
              </label>
              {status === "invalidUsername" && <p role="alert" className="text-sm text-red-700">{tMonitor("invalid")}</p>}
              <label className="block text-sm font-medium">
                {t("email")}
                <input type="email" name="email" required maxLength={254} autoComplete="email"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5" />
              </label>
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" name="consent" required className="mt-1" />
                <span>{t(trialEnabled ? "trialConsent" : "consent")}</span>
              </label>
              {status === "trialCapacity" && <p role="alert" className="text-sm text-red-700">{t("trialCapacity")}</p>}
              {status === "error" ? <p role="alert" className="text-sm text-red-700">{t(trialEnabled ? "trialError" : "error")}</p> : null}
              {status === "confirmationPending" ? <p role="status" className="text-sm text-slate-700">{t("confirmationPending")}</p> : null}
              <button disabled={status === "sending"} type="submit" className="min-h-11 w-full rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
                {t(status === "sending" ? "sending" : status === "confirmationPending" ? "retryConfirmation" : trialEnabled ? "requestTrial" : "submit")}
              </button>
            </form>
          )}
        </>
      )}
    </ProfileActionDialog>
  );
}
