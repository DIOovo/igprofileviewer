"use client";

import { useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { localizedPath } from "@/lib/auth/paths";
import { FEATURE_PROPOSAL_FIELDS, FEATURE_REWARD_DAYS, proposalFieldHasDetail } from "@/lib/feedback/types";

type SubmissionStatus = "idle" | "sending" | "submitted" | "already_submitted" | "sign_in" | "error";

export default function FeatureProposalForm({ inAccount = false }: { inAccount?: boolean }) {
  const t = useTranslations("featureProposals");
  const locale = useLocale();
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const inFlight = useRef(false);
  const [goal, setGoal] = useState("");
  const [blocker, setBlocker] = useState("");
  const [status, setStatus] = useState<SubmissionStatus>("idle");
  const accountUrl = localizedPath(locale, "/account#feature-suggestions");
  const signInUrl = `${localizedPath(locale, "/auth/sign-in")}?returnTo=${encodeURIComponent(accountUrl)}`;
  const hasDetail = proposalFieldHasDetail(goal) && proposalFieldHasDetail(blocker);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !hasDetail) return;
    inFlight.current = true;
    setStatus("sending");
    try {
      const response = await fetch("/api/feature-proposals", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal, blocker }),
      });
      const result = await response.json();
      if (response.ok && (result.status === "submitted" || result.status === "already_submitted")) {
        setStatus(result.status);
        setGoal("");
        setBlocker("");
        if (inAccount) router.refresh();
      } else {
        setStatus(response.status === 401 ? "sign_in" : "error");
      }
    } catch {
      setStatus("error");
    } finally {
      inFlight.current = false;
    }
  }

  if (status === "submitted" || status === "already_submitted") {
    return (
      <div className="space-y-2">
        <p role="status" className="font-medium text-indigo-900">{t(status)}</p>
        {inAccount ? (
          <button type="button" onClick={() => setStatus("idle")} className="text-indigo-800 underline">{t("another")}</button>
        ) : (
          <a href={accountUrl} className="text-indigo-800 underline">{t("viewStatus")}</a>
        )}
      </div>
    );
  }

  const signIn = !isPending && (!session?.user?.emailVerified || status === "sign_in");
  const inputClass = "mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-visible:outline-indigo-500";

  return (
    <div className="space-y-3">
      <p className="text-slate-600">{t("reward", { days: FEATURE_REWARD_DAYS })}</p>
      {isPending && <p role="status" className="text-slate-600">{t("loading")}</p>}
      {signIn && <a href={signInUrl} className="inline-block py-1 font-semibold text-indigo-800 underline">{t("signIn")}</a>}
      {!isPending && !signIn && (
        <form onSubmit={submit} className="space-y-3">
          <label className="block">
            <span className="font-medium">{t("goal")}</span>
            <textarea required rows={2} minLength={FEATURE_PROPOSAL_FIELDS.min} maxLength={FEATURE_PROPOSAL_FIELDS.goal} value={goal} onChange={(event) => setGoal(event.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className="font-medium">{t("blocker")}</span>
            <textarea required rows={2} minLength={FEATURE_PROPOSAL_FIELDS.min} maxLength={FEATURE_PROPOSAL_FIELDS.blocker} value={blocker} onChange={(event) => setBlocker(event.target.value)} className={inputClass} />
          </label>
          <button type="submit" disabled={!hasDetail || status === "sending"} className="min-h-11 rounded-lg bg-indigo-700 px-4 py-2 font-semibold text-white hover:bg-indigo-800 disabled:opacity-60">
            {t(status === "sending" ? "sending" : "submit")}
          </button>
          {status === "error" && <p role="alert" className="text-rose-700">{t("error")}</p>}
        </form>
      )}
    </div>
  );
}
