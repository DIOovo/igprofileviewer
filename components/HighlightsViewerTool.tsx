"use client";

import QuotaUpgradeLink from "./QuotaUpgradeLink";
import ViewerPricingTeaser from "./ViewerPricingTeaser";
import ViewerExamples, { publicAccountExamples } from "./ViewerExamples";
import { isLookupQuotaWall } from "@/lib/analytics/lookup-quota";

import LookupFeedback from "./LookupFeedback";
import { useLookupResume } from "./useLookupResume";
import AccountLookupNotice, { accountLookupReason } from "./AccountLookupNotice";
import { useChatgptOffer, ChatgptOfferNotice } from "./useChatgptOffer";
import { trackLookupResult, trackPvuv } from "@/lib/pvuv/client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import TurnstileWidget from "./TurnstileWidget";
import {
  TURNSTILE_HIGHLIGHT_DETAIL_ACTION,
  TURNSTILE_HIGHLIGHTS_LIST_ACTION,
} from "@/lib/security/turnstile-shared";
import type {
  HighlightDetailResponse,
  HighlightsListResponse,
  InstagramHighlightSummary,
  ViewerBillingMode,
} from "@/lib/types";
import PaymentMethodChoice, {
  createPassOperationId,
  notifyEntitlementsChanged,
} from "./PaymentMethodChoice";
import type { Currency } from "@/lib/currency";
import type { PaymentMethod } from "@/lib/entitlements/payment-method";
import MediaImage from "./MediaImage";
import MediaVideo from "./MediaVideo";
import EntitlementNotice from "./EntitlementNotice";
import { authClient } from "@/lib/auth/client";
import { localizedPath } from "@/lib/auth/paths";
import { isEntitlementMissing, useEntitlementSummary } from "./useEntitlementGate";

function messageFor(response: HighlightsListResponse | HighlightDetailResponse) {
  return response.ok ? null : response.error.message;
}

function HighlightDetail({
  highlight,
  siteKey,
  onClose,
  t,
  locale,
  paymentMethod,
  passOperationId,
  listUsername,
  onPassConsumed,
  freeExperiment,
  currency,
}: {
  currency: Currency;
  freeExperiment?: boolean;
  highlight: InstagramHighlightSummary;
  siteKey: string;
  onClose: () => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  locale: string;
  paymentMethod: PaymentMethod;
  passOperationId?: string;
  listUsername: string;
  onPassConsumed: () => void;
}) {
  const [feedbackRequestId, setFeedbackRequestId] = useState<string | null>(null);
  const [result, setResult] = useState<HighlightDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [verificationUnavailable, setVerificationUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  async function load(token: string | null) {
    if (!token || loading || result?.ok) return;
    setLoading(true);
    setFeedbackRequestId(null);
    setResult(null);
    try {
      trackPvuv("lookup_started", { tool: "highlights" });
      const response = await fetch("/api/highlights/detail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          highlightId: highlight.id,
          billingMode: freeExperiment ? "free" : undefined,
          turnstileToken: token,
          paymentMethod,
          operationId: passOperationId,
          username: paymentMethod === "pass" ? listUsername : undefined,
        }),
      });
      const next = await response.json() as HighlightDetailResponse;
      setFeedbackRequestId(response.headers.get("X-Lookup-Feedback-Id"));
      setResult(next);
      trackLookupResult("highlights", next);
      notifyEntitlementsChanged();
      if (next.ok && paymentMethod === "pass") onPassConsumed();
    } catch {
      trackPvuv("lookup_failed", { tool: "highlights", error_code: "NETWORK_ERROR" });
      setResult({ ok: false, error: { code: "NETWORK_ERROR", message: "We couldn't load this highlight right now." } });
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm" aria-live="polite">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">{t("tool.detailLabel")}</p>
          <h3 className="mt-1 text-xl font-bold text-slate-900">{highlight.title}</h3>
        </div>
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">{t("tool.detailClose")}</button>
      </div>

      {!result && !loading && !verificationUnavailable ? (
        <div className="mt-5 rounded-xl bg-slate-50 p-4">
          <p className="text-center text-sm text-slate-600">{t("tool.detailVerification")}</p>
          <TurnstileWidget
            key={`${highlight.id}:${attempt}`}
            siteKey={siteKey}
            action={TURNSTILE_HIGHLIGHT_DETAIL_ACTION}
            readyMessage={t("tool.readyMessage")}
            onTokenChange={load}
            onUnavailable={() => setVerificationUnavailable(true)}
          />
        </div>
      ) : null}

      {loading ? <p role="status" className="mt-6 text-center text-sm text-slate-600">{t("tool.detailLoading")}</p> : null}
      {verificationUnavailable ? <p role="alert" className="mt-5 text-center text-sm text-amber-700">{t("tool.verificationUnavailable")}</p> : null}
      {result && !result.ok ? (
        <div className="mt-5 rounded-xl bg-amber-50 p-4 text-center">
          <p role="alert" className="text-sm text-amber-800">{messageFor(result)}</p>
          {isLookupQuotaWall(result.error.code) ? (
            <div className="mt-3"><QuotaUpgradeLink tool="highlights" code={result.error.code} currency={currency} /></div>
          ) : (
            <button type="button" onClick={() => { setResult(null); setAttempt((value) => value + 1); }} className="mt-3 text-sm font-semibold text-indigo-600 hover:text-indigo-700">{t("tool.detailTryAgain")}</button>
          )}
        </div>
      ) : null}
      {feedbackRequestId && result ? <LookupFeedback key={feedbackRequestId} lookupId={feedbackRequestId} /> : null}
      {result?.ok ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {result.items.map((item) => {
            const preview = item.mediaType === "image"
              ? item.mediaUrl ?? item.thumbnailUrl
              : item.thumbnailUrl ?? item.mediaUrl;
            return (
              <article key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <div className="relative aspect-[9/16] bg-slate-200">
                  {item.mediaType === "video" && item.mediaUrl ? (
                    <MediaVideo
                      src={item.mediaUrl}
                      poster={item.thumbnailUrl}
                      label={`Public video in ${highlight.title}`}
                      className="h-full w-full object-cover"
                    />
                  ) : preview ? (
                    <MediaImage
                      src={preview}
                      alt={`Public media in ${highlight.title}`}
                      fill
                      sizes="(min-width: 1024px) 220px, (min-width: 640px) 50vw, 100vw"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center px-4 text-center text-sm text-slate-500">{t("tool.mediaUnavailable")}</div>
                  )}
                </div>
                <div className="p-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="capitalize">{item.mediaType ?? "Media"}</span>
                    {item.publishedAt ? <time dateTime={item.publishedAt}>{new Date(item.publishedAt).toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" })}</time> : null}
                  </div>
                  {item.caption ? <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600">{item.caption}</p> : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

export default function HighlightsViewerTool({ currency = "USD" }: { currency?: Currency } = {}) {
  const offer = useChatgptOffer();
  const t = useTranslations("highlightsViewer");
  const entitlementT = useTranslations("entitlement");
  const locale = useLocale();
  const { data: session } = authClient.useSession();
  const isSignedIn = Boolean(session?.user);
  const [input, setInput] = useState("");
  const resume = useLookupResume("highlights", locale, isSignedIn, setInput);
  const resumeT = useTranslations("lookupResume");
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [verificationUnavailable, setVerificationUnavailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedbackRequestId, setFeedbackRequestId] = useState<string | null>(null);
  const [result, setResult] = useState<HighlightsListResponse | null>(null);
  const [selected, setSelected] = useState<InstagramHighlightSummary | null>(null);
  const [widgetGeneration, setWidgetGeneration] = useState(0);
  const [billingMode, setBillingMode] = useState<ViewerBillingMode>("free");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("credits");
  const operationIdRef = useRef<string | undefined>(undefined);
  const operationTargetRef = useRef<string | undefined>(undefined);
  const operationConsumedRef = useRef(false);
  const entitlement = useEntitlementSummary();
  const [entitlementMissing, setEntitlementMissing] = useState(false);

  useEffect(() => {
    if (isSignedIn) {
      setBillingMode("free");
    }
  }, [isSignedIn]);

  useEffect(() => {
    fetch("/api/turnstile/config", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("verification unavailable");
        return response.json() as Promise<{ siteKey?: string }>;
      })
      .then((data) => setSiteKey(data.siteKey ?? null))
      .catch(() => setVerificationUnavailable(true));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    trackPvuv("lookup_submit", { tool: "highlights" });
    setFeedbackRequestId(null);
    setResult(null);
    setSelected(null);
    setEntitlementMissing(false);
    if (!input.trim()) {
      setResult({ ok: false, error: { code: "INVALID_USERNAME", message: "Enter a valid Instagram username." } });
      return;
    }
    if (billingMode !== "free" && isEntitlementMissing(entitlement)) {
      setEntitlementMissing(true);
      return;
    }
    if (!token) {
      setResult({ ok: false, error: { code: "BOT_VERIFICATION_REQUIRED", message: "Complete the verification before viewing highlights." } });
      return;
    }
    setLoading(true);
    const target = input.trim().toLowerCase();
    if (billingMode === "pass") {
      if (
        !operationIdRef.current
        || operationTargetRef.current !== target
        || operationConsumedRef.current
      ) {
        operationIdRef.current = createPassOperationId(paymentMethod);
        operationTargetRef.current = target;
        operationConsumedRef.current = false;
      }
    } else {
      operationIdRef.current = undefined;
      operationTargetRef.current = undefined;
      operationConsumedRef.current = false;
    }
    const operationId = operationIdRef.current;
    try {
      trackPvuv("lookup_started", { tool: "highlights" });
      const response = await fetch("/api/highlights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input,
          turnstileToken: token,
          billingMode,
          paymentMethod: billingMode === "free" ? undefined : paymentMethod,
          operationId,
        }),
      });
      const next = await response.json() as HighlightsListResponse;
      setFeedbackRequestId(response.headers.get("X-Lookup-Feedback-Id"));
      setResult(next);
      trackLookupResult("highlights", next);
      notifyEntitlementsChanged();
    } catch {
      trackPvuv("lookup_failed", { tool: "highlights", error_code: "NETWORK_ERROR" });
      setResult({ ok: false, error: { code: "NETWORK_ERROR", message: "We couldn't load highlights right now." } });
    } finally {
      setLoading(false);
      setToken(null);
      setWidgetGeneration((value) => value + 1);
    }
  }

  function handleBillingModeChange(mode: ViewerBillingMode) {
    setBillingMode(mode);
    if (mode === "credits" || mode === "pass") {
      setPaymentMethod(mode);
    }
  }

  const signInHref = `${localizedPath(locale, "/auth/sign-in")}?returnTo=${encodeURIComponent(localizedPath(locale, "/highlights-viewer"))}`;

  const notice = !offer?.eligible ? <p className="mt-3 text-center text-sm text-slate-500">{t("tool.notice")}</p> : null;

  return (
    <div id="highlights-search" className="mx-auto max-w-3xl scroll-mt-24">
      <ChatgptOfferNotice offer={offer} />
      {resume.restored && <p role="status" className="mb-4 text-center text-sm text-slate-600">{resumeT("ready")}</p>}
      <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-lg shadow-slate-200/60 sm:flex sm:gap-3">
        <label htmlFor="highlights-username" className="sr-only">{t("tool.label")}</label>
        <input id="highlights-username" value={input} onChange={(event) => { setInput(event.target.value); resume.remember(event.target.value); }} type="text" autoComplete="off" placeholder={t("tool.placeholder")} className="h-12 w-full rounded-xl border-0 bg-slate-50 px-4 text-base text-slate-900 outline-none ring-indigo-500 placeholder:text-slate-400 focus:ring-2" />
        <button type="submit" data-plausible-click="highlights_lookup_submit" data-plausible-section="highlights_tool" disabled={loading || !siteKey || verificationUnavailable} className="mt-3 h-12 w-full rounded-xl bg-indigo-600 px-6 font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:mt-0 sm:w-auto sm:min-w-40">
          {loading ? t("tool.buttonLoading") : t("tool.buttonReady")}
        </button>
      </form>
      {locale === "en" ? (
        <>
          <ViewerExamples
            label="Try a public account"
            examples={publicAccountExamples}
            onSelect={(value) => { setInput(value); resume.remember(value); }}
            disabled={loading}
          />
          <ViewerPricingTeaser section="highlights_viewer_hero" />
          {notice}
        </>
      ) : null}
      <fieldset className="mt-3 flex flex-wrap items-center gap-2">
        <legend className="sr-only">{t("tool.billingLabel")}</legend>
        {locale !== "en" ? (
          <span aria-hidden="true" className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{t("tool.billingLabel")}</span>
        ) : null}
        {(["free", "credits"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => handleBillingModeChange(option)}
            data-plausible-click={`highlights_billing_${option}`}
            data-plausible-section="highlights_tool"
            aria-pressed={billingMode === option}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${billingMode === option ? "bg-indigo-100 text-indigo-700" : "bg-slate-50 text-slate-600 hover:bg-slate-100"}`}
          >
            {t(option === "free" ? "tool.billingFree" : option === "credits" ? "tool.billingCredits" : "tool.billingPass")}
          </button>
        ))}
      </fieldset>
      {billingMode !== "free" ? (
        <PaymentMethodChoice
          value={billingMode === "pass" ? "pass" : "credits"}
          onChange={(method) => handleBillingModeChange(method)}
          currency={currency}
          hideTryOnce
        />
      ) : null}
      {locale !== "en" ? notice : null}
      {siteKey && !verificationUnavailable ? (
        <TurnstileWidget key={`list:${widgetGeneration}`} siteKey={siteKey} action={TURNSTILE_HIGHLIGHTS_LIST_ACTION} readyMessage={t("tool.readyMessage")} onTokenChange={setToken} onUnavailable={() => setVerificationUnavailable(true)} />
      ) : null}
      {verificationUnavailable ? <p role="alert" className="mt-4 text-center text-sm text-amber-700">{t("tool.verificationUnavailable")}</p> : null}
      {entitlementMissing && billingMode !== "free" ? <EntitlementNotice notice={entitlementT("notice")} pricingLink={entitlementT("pricingLink")} /> : null}

      {result && !result.ok && result.error.code === "AUTH_REQUIRED" ? (
        <div role="alert" className="mx-auto mt-6 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">{t("tool.errorTitle")}</p>
          <p className="mt-1">{result.error.message}</p>
          <a href={signInHref} onClick={() => { resume.remember(input, true); trackPvuv("login_click", { tool: "highlights" }); }} className="mt-2 inline-block font-semibold text-indigo-700">{t("tool.signIn")}</a>
        </div>
      ) : null}

      {result && !result.ok && (result.error.code === "FREE_VIEWER_DAILY_LIMIT_REACHED" || result.error.code === "FREE_VIEWER_BUDGET_REACHED") ? (
        <div role="alert" className="mx-auto mt-6 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">{t("tool.errorTitle")}</p>
          <p className="mt-1">{result.error.message}</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <QuotaUpgradeLink tool="highlights" code={result.error.code} currency={currency} />
            <button type="button" onClick={() => { handleBillingModeChange("credits"); setResult(null); }} className="font-semibold text-indigo-700">{t("tool.useCredits")}</button>
          </div>
        </div>
      ) : null}

      {result && !result.ok && accountLookupReason(result.error.code) ? <AccountLookupNotice code={result.error.code} /> : null}

      {result && !result.ok && !accountLookupReason(result.error.code) && result.error.code !== "AUTH_REQUIRED" && result.error.code !== "FREE_VIEWER_DAILY_LIMIT_REACHED" && result.error.code !== "FREE_VIEWER_BUDGET_REACHED" ? (
        <div role="alert" className="mt-5 rounded-xl bg-amber-50 p-4 text-center text-sm text-amber-800">
          <p>{messageFor(result)}</p>
          {isLookupQuotaWall(result.error.code) ? (
            <div className="mt-2"><QuotaUpgradeLink tool="highlights" code={result.error.code} currency={currency} /></div>
          ) : null}
        </div>
      ) : null}

      {feedbackRequestId && result ? <LookupFeedback key={feedbackRequestId} lookupId={feedbackRequestId} /> : null}
      {result?.ok ? (
        <div className="mt-8">
          <div className="flex items-end justify-between gap-4 text-left">
            <div><p className="text-sm text-slate-500">{t("tool.resultHeader")}</p><h2 className="text-2xl font-bold text-slate-900">@{result.username}</h2></div>
            <p className="text-sm text-slate-500">{t("tool.resultNote")}</p>
          </div>
          <div className="mt-5 flex gap-5 overflow-x-auto pb-3">
            {result.highlights.map((highlight) => (
              <button key={highlight.id} type="button" data-plausible-click="highlight_detail_open" data-plausible-section="highlights_results" onClick={() => setSelected(highlight)} className="group w-28 shrink-0 text-center">
                <span className="relative mx-auto block h-24 w-24 overflow-hidden rounded-full border-2 border-indigo-200 bg-slate-100 p-1 transition group-hover:border-indigo-500">
                  <span className="relative block h-full w-full overflow-hidden rounded-full bg-slate-200">
                    {highlight.coverUrl ? (
                      <MediaImage
                        src={highlight.coverUrl}
                        alt=""
                        fill
                        sizes="96px"
                        className="object-cover"
                      />
                    ) : null}
                  </span>
                </span>
                <span className="mt-2 block truncate text-sm font-semibold text-slate-800">{highlight.title}</span>
                {highlight.itemCount !== null ? <span className="block text-xs text-slate-500">{t("tool.itemCount", { count: highlight.itemCount })}</span> : null}
              </button>
            ))}
          </div>
          {selected && siteKey ? (
            <HighlightDetail
              currency={currency}
              key={selected.id}
              highlight={selected}
              freeExperiment={offer?.eligible === true && billingMode === "free"}
              siteKey={siteKey}
              onClose={() => setSelected(null)}
              t={t}
              locale={locale}
              paymentMethod={paymentMethod}
              passOperationId={operationIdRef.current}
              listUsername={result.username}
              onPassConsumed={() => {
                operationConsumedRef.current = true;
                notifyEntitlementsChanged();
              }}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
