"use client";

import QuotaUpgradeLink from "./QuotaUpgradeLink";
import ViewerPricingTeaser from "./ViewerPricingTeaser";
import { isLookupQuotaWall } from "@/lib/analytics/lookup-quota";

import LookupFeedback from "./LookupFeedback";
import { useLookupResume } from "./useLookupResume";
import AccountLookupNotice, { accountLookupReason } from "./AccountLookupNotice";
import { useChatgptOffer, ChatgptOfferNotice } from "./useChatgptOffer";
import { trackLookupResult, trackPvuv } from "@/lib/pvuv/client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { TURNSTILE_ANONYMOUS_STORY_ACTION } from "@/lib/security/turnstile-shared";
import type { InstagramStoryItem, StoryLookupResponse, ViewerBillingMode } from "@/lib/types";
import TurnstileWidget from "./TurnstileWidget";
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

function formatDuration(seconds: number) {
  return `${Math.round(seconds)}s`;
}

function formatPublishedAt(value: string, locale: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toLocaleString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function StoryMedia({ story, username, t }: { story: InstagramStoryItem; username: string; t: (key: string, params?: Record<string, string>) => string }) {
  const label = story.mediaType === "video"
    ? t("tool.storyVideoAriaLabel", { username })
    : t("tool.storyImageAlt", { username });

  if (story.mediaType === "video") {
    return (
      <MediaVideo
        key={story.id}
        src={story.mediaUrl}
        poster={story.thumbnailUrl ?? undefined}
        label={label}
        className="h-full w-full object-contain"
        fallbackClassName="flex h-full w-full items-center justify-center bg-slate-900 text-slate-400"
      />
    );
  }
  return (
    <MediaImage
      key={story.id}
      src={story.mediaUrl}
      alt={t("tool.storyImageAlt", { username })}
      fill
      sizes="(min-width: 448px) 448px, 100vw"
      className="h-full w-full object-contain"
      fallbackClassName="flex h-full w-full items-center justify-center bg-slate-900 text-slate-400"
    />
  );
}

function StoryResult({ result, t, locale }: { result: Extract<StoryLookupResponse, { ok: true }>; t: (key: string, params?: Record<string, string | number>) => string; locale: string }) {
  const [index, setIndex] = useState(0);

  useEffect(() => setIndex(0), [result]);

  if (result.status === "NO_ACTIVE_STORIES") {
    return (
      <div className="mx-auto mt-8 max-w-2xl rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">@{result.account.username}</h2>
        <p className="mt-3 text-sm text-slate-600">{t("tool.noStories")}</p>
      </div>
    );
  }

  const story = result.stories[index];
  const publishedLabel = story.publishedAt ? formatPublishedAt(story.publishedAt, locale) : null;
  const author = story.author;
  return (
    <article className="mx-auto mt-8 max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-lg">
      <header className="flex items-center justify-between gap-4 border-b border-slate-100 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-900">@{author?.username ?? result.account.username}</p>
          {author?.displayName ? <p className="truncate text-xs text-slate-500">{author.displayName}{author.verified ? ` · ${t("tool.verified")}` : ""}</p> : null}
        </div>
        <p className="shrink-0 text-sm font-medium text-slate-500">{t("tool.indexLabel", { current: index + 1, total: result.stories.length })}</p>
      </header>

      <div className="flex aspect-[9/16] max-h-[70vh] items-center justify-center bg-black">
        <StoryMedia story={story} username={result.account.username} t={t} />
      </div>

      <div className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
          {publishedLabel && story.publishedAt ? <time dateTime={story.publishedAt}>{t("tool.postedLabel", { date: publishedLabel })}</time> : <span />}
          {story.mediaType === "video" && story.durationSeconds !== null ? <span>{formatDuration(story.durationSeconds)}</span> : null}
        </div>
        {story.caption ? <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600">{story.caption}</p> : null}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setIndex((value) => Math.max(0, value - 1))}
            disabled={index === 0}
            aria-label={t("tool.previousAriaLabel")}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("tool.previous")}
          </button>
          <button
            type="button"
            onClick={() => setIndex((value) => Math.min(result.stories.length - 1, value + 1))}
            disabled={index === result.stories.length - 1}
            aria-label={t("tool.nextAriaLabel")}
            className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {t("tool.next")}
          </button>
        </div>
      </div>
    </article>
  );
}

export default function AnonymousStoryViewerTool({ currency = "USD" }: { currency?: Currency } = {}) {
  const offer = useChatgptOffer();
  const t = useTranslations("anonymousStoryViewer");
  const entitlementT = useTranslations("entitlement");
  const locale = useLocale();
  const { data: session } = authClient.useSession();
  const isSignedIn = Boolean(session?.user);
  const [username, setUsername] = useState("");
  const resume = useLookupResume("story", locale, isSignedIn, setUsername);
  const resumeT = useTranslations("lookupResume");
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [verificationUnavailable, setVerificationUnavailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedbackRequestId, setFeedbackRequestId] = useState<string | null>(null);
  const [result, setResult] = useState<StoryLookupResponse | null>(null);
  const [widgetGeneration, setWidgetGeneration] = useState(0);
  const [billingMode, setBillingMode] = useState<ViewerBillingMode>("free");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("credits");
  const operationIdRef = useRef<string | undefined>(undefined);
  const operationTargetRef = useRef<string | undefined>(undefined);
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
    trackPvuv("lookup_submit", { tool: "story" });
    setFeedbackRequestId(null);
    setResult(null);
    setEntitlementMissing(false);
    if (!username.trim()) {
      setResult({ ok: false, error: { code: "INVALID_USERNAME", message: "Enter a valid Instagram username." } });
      return;
    }
    if (billingMode !== "free" && isEntitlementMissing(entitlement)) {
      setEntitlementMissing(true);
      return;
    }
    if (!token) {
      setResult({ ok: false, error: { code: "BOT_VERIFICATION_REQUIRED", message: "Complete the verification before viewing stories." } });
      return;
    }

    setLoading(true);
    const target = username.trim().toLowerCase();
    if (billingMode === "pass") {
      if (!operationIdRef.current || operationTargetRef.current !== target) {
        operationIdRef.current = createPassOperationId(paymentMethod);
        operationTargetRef.current = target;
      }
    } else {
      operationIdRef.current = undefined;
      operationTargetRef.current = undefined;
    }
    const operationId = operationIdRef.current;
    try {
      trackPvuv("lookup_started", { tool: "story" });
      const response = await fetch("/api/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          turnstileToken: token,
          billingMode,
          paymentMethod: billingMode === "free" ? undefined : paymentMethod,
          operationId,
        }),
      });
      const next = await response.json() as StoryLookupResponse;
      setFeedbackRequestId(response.headers.get("X-Lookup-Feedback-Id"));
      setResult(next);
      trackLookupResult("story", next);
      if (
        next.ok
        && next.status === "ACTIVE_STORIES"
        && billingMode === "pass"
      ) {
        operationIdRef.current = undefined;
        operationTargetRef.current = undefined;
        notifyEntitlementsChanged();
      } else if (next.ok) {
        operationIdRef.current = undefined;
        operationTargetRef.current = undefined;
      }
    } catch {
      trackPvuv("lookup_failed", { tool: "story", error_code: "NETWORK_ERROR" });
      setResult({ ok: false, error: { code: "NETWORK_ERROR", message: "We couldn't load the stories right now. Please try again." } });
    } finally {
      if (offer?.eligible) notifyEntitlementsChanged();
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

  const signInHref = `${localizedPath(locale, "/auth/sign-in")}?returnTo=${encodeURIComponent(localizedPath(locale, "/anonymous-story-viewer"))}`;

  const notice = !offer?.eligible ? <p className="mt-3 text-center text-sm text-slate-500">{t("tool.notice")}</p> : null;

  return (
    <div id="story-search" className="mx-auto max-w-3xl scroll-mt-24">
      <ChatgptOfferNotice offer={offer} />
      {resume.restored && <p role="status" className="mb-4 text-center text-sm text-slate-600">{resumeT("ready")}</p>}
      <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-lg shadow-slate-200/60 sm:flex sm:gap-3">
        <label htmlFor="story-username" className="sr-only">{t("tool.label")}</label>
        <input
          id="story-username"
          name="username"
          value={username}
          onChange={(event) => { setUsername(event.target.value); resume.remember(event.target.value); }}
          type="text"
          autoComplete="off"
          placeholder={t("tool.placeholder")}
          className="h-12 w-full rounded-xl border-0 bg-slate-50 px-4 text-base text-slate-900 outline-none ring-indigo-500 placeholder:text-slate-400 focus:ring-2"
        />
        <button
          type="submit"
          data-plausible-click="story_lookup_submit"
          data-plausible-section="story_tool"
          disabled={loading || !siteKey || verificationUnavailable}
          className="mt-3 h-12 w-full rounded-xl bg-indigo-600 px-6 font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:mt-0 sm:w-auto sm:min-w-40"
        >
          {loading ? t("tool.buttonLoading") : t("tool.buttonReady")}
        </button>
      </form>
      {locale === "en" ? (
        <>
          <ViewerPricingTeaser section="story_viewer_hero" />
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
            data-plausible-click={`story_billing_${option}`}
            data-plausible-section="story_tool"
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
        <TurnstileWidget
          key={`stories:${widgetGeneration}`}
          siteKey={siteKey}
          action={TURNSTILE_ANONYMOUS_STORY_ACTION}
          readyMessage={t("tool.readyMessage")}
          onTokenChange={setToken}
          onUnavailable={() => setVerificationUnavailable(true)}
        />
      ) : null}
      {verificationUnavailable ? <p role="alert" className="mt-4 text-center text-sm text-amber-700">{t("tool.verificationUnavailable")}</p> : null}
      {entitlementMissing && billingMode !== "free" ? <EntitlementNotice notice={entitlementT("notice")} pricingLink={entitlementT("pricingLink")} /> : null}
      <div aria-live="polite">
        {loading ? <p role="status" className="mt-6 text-center text-sm text-slate-600">{t("tool.buttonLoading")}</p> : null}

        {result && !result.ok && result.error.code === "AUTH_REQUIRED" ? (
          <div role="alert" className="mx-auto mt-6 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">{t("tool.errorTitle")}</p>
            <p className="mt-1">{result.error.message}</p>
            <a href={signInHref} onClick={() => { resume.remember(username, true); trackPvuv("login_click", { tool: "story" }); }} className="mt-2 inline-flex font-semibold text-indigo-700">{t("tool.signIn")}</a>
          </div>
        ) : null}

        {result && !result.ok && (result.error.code === "FREE_VIEWER_DAILY_LIMIT_REACHED" || result.error.code === "FREE_VIEWER_BUDGET_REACHED") ? (
          <div role="alert" className="mx-auto mt-6 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">{t("tool.errorTitle")}</p>
            <p className="mt-1">{result.error.message}</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <QuotaUpgradeLink tool="story" code={result.error.code} currency={currency} />
              <button type="button" onClick={() => { handleBillingModeChange("credits"); setResult(null); }} className="font-semibold text-indigo-700">{t("tool.useCredits")}</button>
            </div>
          </div>
        ) : null}

        {result && !result.ok && accountLookupReason(result.error.code) ? <AccountLookupNotice code={result.error.code} /> : null}

      {result && !result.ok && !accountLookupReason(result.error.code) && result.error.code !== "AUTH_REQUIRED" && result.error.code !== "FREE_VIEWER_DAILY_LIMIT_REACHED" && result.error.code !== "FREE_VIEWER_BUDGET_REACHED" ? (
          <div role="alert" className="mx-auto mt-6 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">{t("tool.errorTitle")}</p>
            <p className="mt-1">{result.error.message}</p>
            {isLookupQuotaWall(result.error.code) ? (
              <div className="mt-2"><QuotaUpgradeLink tool="story" code={result.error.code} currency={currency} /></div>
            ) : result.error.pricingUrl ? <a href={result.error.pricingUrl} className="mt-2 inline-flex font-semibold text-indigo-700">{t("tool.errorPricingLink")}</a> : null}
          </div>
        ) : null}

        {result?.ok ? <StoryResult result={result} t={t} locale={locale} /> : null}
      {feedbackRequestId && result ? <LookupFeedback key={feedbackRequestId} lookupId={feedbackRequestId} /> : null}
      </div>
    </div>
  );
}
