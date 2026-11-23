"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { FEATURE_REWARD_DAYS, SURVEY_RATINGS, type SurveyRating } from "@/lib/feedback/types";
import { notifyEntitlementsChanged } from "./PaymentMethodChoice";
import FeatureProposalForm from "./FeatureProposalForm";

export default function LookupFeedback({ lookupId }: { lookupId: string }) {
  const t = useTranslations("lookupFeedback");
  const tProposal = useTranslations("featureProposals");
  const id = useId();
  const inFlight = useRef(false);
  const [rating, setRating] = useState<SurveyRating | null>(null);
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "granted" | "already_claimed" | "network_limit" | "error">("idle");
  const proposalsEnabled = process.env.NEXT_PUBLIC_LOOKUP_FEATURE_PROPOSALS_ENABLED === "true";
  const featureRequest = comment.trim();
  const ready = Boolean(rating && (proposalsEnabled || featureRequest));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || inFlight.current) return;
    inFlight.current = true;
    setStatus("sending");
    try {
      const response = await fetch("/api/lookup-feedback", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lookupId, rating, comment: proposalsEnabled ? undefined : featureRequest }),
      });
      const result = await response.json();
      if (response.ok && (result.status === "granted" || result.status === "already_claimed")) {
        setStatus(result.status);
        notifyEntitlementsChanged();
      } else setStatus(result.status === "network_limit" ? "network_limit" : "error");
    } catch {
      setStatus("error");
    } finally {
      inFlight.current = false;
    }
  }

  const finished = status === "granted" || status === "already_claimed";
  return (
    <section aria-label={t("title")} className="mx-auto mt-6 max-w-2xl rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-800 sm:px-5">
      {finished ? <p role="status" className="font-medium text-indigo-900">{t(status)}</p> : (
        <details>
          <summary className="cursor-pointer font-semibold text-indigo-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-500">{t("title")}</summary>
          <form onSubmit={submit} className="mt-3 space-y-4">
            <p className="text-slate-600">{t("privacy")}</p>
            <fieldset>
              <legend className="font-medium">{t("ratingQuestion")}</legend>
              <div className="mt-2 grid max-w-xs grid-cols-5 gap-2">
                {SURVEY_RATINGS.map((value) => (
                  <label key={value} className="cursor-pointer">
                    <input type="radio" name={id} value={value} checked={rating === value} onChange={() => setRating(value)} aria-label={t("ratingLabel", { value })} className="peer sr-only" />
                    <span className="flex min-h-11 items-center justify-center rounded-lg border border-slate-300 font-semibold text-slate-700 hover:border-indigo-500 peer-checked:border-indigo-700 peer-checked:bg-indigo-700 peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-600">{value}</span>
                  </label>
                ))}
              </div>
              <div className="mt-1 flex max-w-xs justify-between gap-3 text-xs text-slate-600">
                <span>{t("ratingLow")}</span>
                <span className="text-right">{t("ratingHigh")}</span>
              </div>
            </fieldset>
            {!proposalsEnabled && <label className="block">
              <span className="font-medium">{t("comment")}</span>
              <textarea required rows={3} maxLength={300} value={comment} onChange={(event) => setComment(event.target.value)} placeholder={t("placeholder")} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus-visible:outline-indigo-500" />
            </label>}
            <button type="submit" disabled={!ready || status === "sending"} className="min-h-11 rounded-lg bg-indigo-700 px-4 py-2 font-semibold text-white hover:bg-indigo-800 disabled:opacity-60">{t(status === "sending" ? "sending" : "submit")}</button>
            {(status === "error" || status === "network_limit") && <p role="alert" className="text-rose-700">{t(status)}</p>}
          </form>
        </details>
      )}
      {proposalsEnabled && (
        <details className="mt-3 border-t border-slate-200 pt-3">
          <summary className="cursor-pointer font-semibold text-indigo-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-500">{tProposal("optionalTitle", { days: FEATURE_REWARD_DAYS })}</summary>
          <div className="mt-3"><FeatureProposalForm /></div>
        </details>
      )}
    </section>
  );
}
