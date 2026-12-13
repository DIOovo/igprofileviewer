"use client";

import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import ProfileActionDialog from "./ProfileActionDialog";

export default function ProfileMonitorWaitlist({ onClose }: { onClose: () => void }) {
  const t = useTranslations("profileMonitorWaitlist");
  const locale = useLocale();
  const [status, setStatus] = useState<"idle" | "sending" | "registered" | "confirmationPending" | "error">("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;
    const form = new FormData(event.currentTarget);
    setStatus("sending");
    try {
      const response = await fetch("/api/profile-monitor/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), consent: form.get("consent") === "on", locale }),
      });
      setStatus(response.status === 202 ? "confirmationPending" : response.ok ? "registered" : "error");
    } catch {
      setStatus("error");
    }
  }

  return (
    <ProfileActionDialog title={t("title")} description={t("description")} closeLabel={t("close")} onClose={onClose} busy={status === "sending"}>
      {status === "registered" ? <p role="status" className="mt-4 text-sm font-medium text-emerald-800">{t("success")}</p> : (
        <form className="mt-4 space-y-3" onSubmit={submit}>
          <label className="block text-sm font-medium">
            {t("email")}
            <input type="email" name="email" required maxLength={254} autoComplete="email"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5" />
          </label>
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" name="consent" required className="mt-1" />
            <span>{t("consent")}</span>
          </label>
          {status === "error" ? <p role="alert" className="text-sm text-red-700">{t("error")}</p> : null}
          {status === "confirmationPending" ? <p role="status" className="text-sm text-slate-700">{t("confirmationPending")}</p> : null}
          <button disabled={status === "sending"} type="submit" className="min-h-11 w-full rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
            {t(status === "sending" ? "sending" : status === "confirmationPending" ? "retryConfirmation" : "submit")}
          </button>
        </form>
      )}
    </ProfileActionDialog>
  );
}
