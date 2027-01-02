"use client";

import LookupFeedback from "./LookupFeedback";
import { useChatgptOffer, ChatgptOfferNotice } from "./useChatgptOffer";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import type { InstagramProfile, ProfileErrorCode, ViewerBillingMode } from "@/lib/types";
import { fetchProfile, fetchProfilePreview } from "@/lib/client";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import { authClient } from "@/lib/auth/client";
import { localizedPath } from "@/lib/auth/paths";
import { clearProfileLookupIntent, consumeProfileLookupIntent, saveProfileLookupIntent } from "@/lib/auth/profile-lookup-intent";
import { TRACKING_EVENTS, trackPlausible } from "@/lib/tracking";
import LoadingState from "./LoadingState";
import ErrorState from "./ErrorState";
import ProfileResult from "./ProfileResult";
import ProfileFreeLookupNotice from "./ProfileFreeLookupNotice";
import QuotaUpgradeLink from "./QuotaUpgradeLink";
import { isLookupQuotaWall } from "@/lib/analytics/lookup-quota";
import ProfileLookupSignIn from "./auth/ProfileLookupSignIn";
import ProfileMonitorWaitlist from "./ProfileMonitorWaitlist";
import TurnstileWidget from "./TurnstileWidget";
import PaymentMethodChoice, {
  createPassOperationId,
  notifyEntitlementsChanged,
} from "./PaymentMethodChoice";
import type { Currency } from "@/lib/currency";
import type { PaymentMethod } from "@/lib/entitlements/payment-method";

type Status =
  | { type: "idle" }
  | { type: "loading"; username: string }
  | { type: "success"; profile: InstagramProfile; previewOnly: boolean }
  | { type: "error"; code: ProfileErrorCode; username: string; message?: string; freeResetsAt?: string };

const FREE_LIMIT_CODES = new Set(["FREE_VIEWER_DAILY_LIMIT_REACHED", "FREE_VIEWER_BUDGET_REACHED", "FREE_DAILY_LIMIT_REACHED"]);
const SAFE_ERROR_CODES = new Set<ProfileErrorCode>([
  "PROFILE_LOOKUP_DISABLED", "FREE_TIER_DISABLED", "NOT_FOUND", "PRIVATE",
  "BOT_VERIFICATION_REQUIRED", "BOT_VERIFICATION_UNAVAILABLE", "FREE_DAILY_LIMIT_REACHED",
  "FREE_VIEWER_DAILY_LIMIT_REACHED", "FREE_VIEWER_BUDGET_REACHED", "MONTHLY_CREDIT_LIMIT_REACHED",
  "FREE_VIEWER_LOOKUP_IN_PROGRESS",
  "AUTH_REQUIRED", "ONE_TIME_PASS_REQUIRED", "PASS_OPERATION_CONFLICT", "INVALID_PAYMENT_METHOD",
  "UPSTREAM_TIMEOUT", "UPSTREAM_ERROR", "UPSTREAM_UNAVAILABLE", "INSUFFICIENT_CREDITS",
  "CONFIGURATION_ERROR", "RATE_LIMITED", "INVALID_USERNAME", "NETWORK", "NETWORK_ERROR", "INTERNAL",
]);

export default function HeroSearch({
  profileLookupEnabled,
  googleSignInEnabled = false,
  currency = "USD",
  monitorWaitlistEnabled = false,
  monitorTrialEnabled = false,
}: {
  profileLookupEnabled: boolean;
  googleSignInEnabled?: boolean;
  currency?: Currency;
  monitorWaitlistEnabled?: boolean;
  monitorTrialEnabled?: boolean;
}) {
  const t = useTranslations("heroSearch");
  const tCta = useTranslations("bottomCTA");
  const tMonitor = useTranslations("profileMonitorWaitlist");
  const locale = useLocale();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const isSignedIn = Boolean(session?.user);
  const offer = useChatgptOffer(isSignedIn ? undefined : "profile");
  const [input, setInput] = useState("");
  const [feedbackRequestId, setFeedbackRequestId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ type: "idle" });
  const [billingMode, setBillingMode] = useState<ViewerBillingMode>("free");
  const promoFree = offer?.eligible === true && billingMode === "free"
    && (offer.source !== "chrome" || (!isSignedIn && offer.remaining !== 0));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("credits");
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileConfigLoaded, setTurnstileConfigLoaded] = useState(false);
  const [verificationUnavailable, setVerificationUnavailable] = useState(false);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [signInTarget, setSignInTarget] = useState<string | null>(null);
  const [monitorOpen, setMonitorOpen] = useState(false);
  const [lookupRestored, setLookupRestored] = useState(false);
  const [intentUnavailable, setIntentUnavailable] = useState(false);
  const previewOnly = !isSignedIn && !promoFree && billingMode === "free";
  const signInInstead = !isSignedIn && !promoFree && (!previewOnly || verificationUnavailable);
  const canVerify = profileLookupEnabled && (!sessionPending || promoFree);
  const resultsRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestInFlightRef = useRef(false);
  const operationIdRef = useRef<string | undefined>(undefined);
  const operationTargetRef = useRef<string | undefined>(undefined);

  function profileEvent(event: string, code?: ProfileErrorCode, mode = billingMode) {
    trackPlausible(event, {
      tool: "profile", source: "home", signed_in: isSignedIn,
      ...(!isSignedIn && offer?.source === "chrome" ? { offer_source: "chrome" } : {}),
      ...(mode === "pass" ? {} : { billing_mode: mode }),
      ...(code ? { error_code: SAFE_ERROR_CODES.has(code) ? code : "INTERNAL" } : {}),
    });
  }

  useEffect(() => {
    if (sessionPending || !isSignedIn || window.location.hash !== "#search") return;
    const username = consumeProfileLookupIntent(locale);
    if (!username) return;
    setInput(username);
    setLookupRestored(true);
    trackPlausible(TRACKING_EVENTS.profileLoginReturn, {
      tool: "profile", source: "home", signed_in: true, billing_mode: "free",
    });
    inputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [isSignedIn, sessionPending, locale]);

  useEffect(() => {
    if (isSignedIn) {
      setBillingMode("free");
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (!canVerify) return;
    let active = true;
    fetch("/api/turnstile/config", { cache: "no-store" })
      .then(async (response) => {
        const payload = (await response.json()) as {
          siteKey?: unknown;
          verificationRequired?: unknown;
        };
        if (!response.ok || payload.verificationRequired !== true ||
          typeof payload.siteKey !== "string" || !payload.siteKey.trim()) {
          throw new Error("Turnstile configuration unavailable");
        }
        if (!active) return;
        setTurnstileSiteKey(payload.siteKey);
      })
      .catch(() => {
        if (active) setVerificationUnavailable(true);
      })
      .finally(() => { if (active) setTurnstileConfigLoaded(true); });
    return () => { active = false; };
  }, [canVerify]);

  async function runLookup(
    raw: string,
    operationId = operationIdRef.current,
    mode = billingMode,
    method = paymentMethod,
  ) {
    if (!canVerify) return;
    const cachedPreview = previewOnly && mode === "free";
    if (!isSignedIn && !promoFree && !cachedPreview) return;
    if (requestInFlightRef.current) return;
    const username = normalizeInstagramUsername(raw);
    if (!username) {
      setStatus({ type: "error", code: "INVALID_USERNAME", username: "" });
      return;
    }
    if (!turnstileToken) {
      setStatus({
        type: "error",
        code: verificationUnavailable
          ? "BOT_VERIFICATION_UNAVAILABLE"
          : "BOT_VERIFICATION_REQUIRED",
        username,
      });
      return;
    }

    const token = turnstileToken;
    requestInFlightRef.current = true;
    setTurnstileToken(null);
    setFeedbackRequestId(null);
    setStatus({ type: "loading", username });
    profileEvent(TRACKING_EVENTS.profileRequestStarted, undefined, mode);
    try {
      const data = cachedPreview
        ? await fetchProfilePreview(raw, token)
        : await fetchProfile(raw, token, mode, method, operationId);
      setFeedbackRequestId(data.feedbackRequestId ?? null);
      if (data.ok) {
        profileEvent(TRACKING_EVENTS.profileSuccess, undefined, mode);
        setStatus({ type: "success", profile: data.profile, previewOnly: cachedPreview });
        if (mode === "pass") {
          operationIdRef.current = undefined;
          operationTargetRef.current = undefined;
          notifyEntitlementsChanged();
        }
      } else {
        const previewMiss = cachedPreview && data.error.code === "AUTH_REQUIRED";
        if (previewMiss) profileEvent(TRACKING_EVENTS.profileLoginRequired);
        else profileEvent(TRACKING_EVENTS.profileFailed, data.error.code, mode);
        if (isLookupQuotaWall(data.error.code)) {
          profileEvent(TRACKING_EVENTS.profileFreeLimitReached, data.error.code, mode);
        }
        setStatus({
          type: "error",
          code: SAFE_ERROR_CODES.has(data.error.code) ? data.error.code : "INTERNAL",
          username,
          message: previewMiss ? t("previewUnavailable") : data.error.message,
          freeResetsAt: data.error.freeResetsAt,
        });
      }
    } catch {
      profileEvent(TRACKING_EVENTS.profileFailed, "NETWORK", mode);
      setStatus({ type: "error", code: "NETWORK", username });
    } finally {
      if (offer?.eligible) notifyEntitlementsChanged();
      requestInFlightRef.current = false;
      setTurnstileReset((value) => value + 1);
    }

    requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function openLookupSignIn(target: string) {
    if (signInTarget) return;
    if (!saveProfileLookupIntent(target, locale)) {
      setIntentUnavailable(true);
      return;
    }
    setIntentUnavailable(false);
    setSignInTarget(target);
    trackPlausible(TRACKING_EVENTS.loginClick, { source: "home", tool: "profile" });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profileLookupEnabled || offer === null || (sessionPending && !promoFree) || requestInFlightRef.current || signInTarget) return;
    const target = normalizeInstagramUsername(input);
    if (!target) {
      setStatus({ type: "error", code: "INVALID_USERNAME", username: "" });
      return;
    }
    profileEvent(TRACKING_EVENTS.profileSubmit);
    if (signInInstead) {
      profileEvent(TRACKING_EVENTS.profileLoginRequired);
      openLookupSignIn(target);
      return;
    }
    if (billingMode === "pass" && target) {
      if (!operationIdRef.current || operationTargetRef.current !== target) {
        operationIdRef.current = createPassOperationId(paymentMethod);
        operationTargetRef.current = target;
      }
    } else {
      operationIdRef.current = undefined;
      operationTargetRef.current = undefined;
    }
    void runLookup(input, operationIdRef.current);
  }

  function handleBillingModeChange(mode: ViewerBillingMode) {
    setBillingMode(mode);
    if (mode === "credits" || mode === "pass") {
      setPaymentMethod(mode);
    }
  }

  const lastUsername =
    status.type === "loading" || status.type === "error"
      ? status.username
      : undefined;

  return (
    <div>
      <ChatgptOfferNotice offer={isSignedIn && offer?.source === "chrome" ? null : offer} />
      <form
        id="search"
        onSubmit={handleSubmit}
        className="mx-auto flex w-full max-w-xl scroll-mt-24 flex-col gap-3 sm:flex-row"
      >
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
            <Search className="h-5 w-5" aria-hidden="true" />
          </span>
          <input
            ref={inputRef}
            id="search-input"
            type="text"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={t("placeholder")}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="h-14 w-full rounded-xl border border-slate-200 bg-white pl-12 pr-4 text-base text-slate-900 shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            aria-label={t("ariaLabel")}
          />
        </div>
        <div className={monitorWaitlistEnabled ? "flex flex-wrap gap-2 sm:flex-nowrap" : "contents"}>
          <button
            type="submit"
            data-plausible-click="profile_lookup_submit"
            data-plausible-section="profile_tool"
            disabled={
              !profileLookupEnabled ||
              offer === null ||
              (sessionPending && !promoFree) ||
              Boolean(signInTarget) ||
              status.type === "loading" ||
              (!signInInstead && (!turnstileToken || verificationUnavailable))
            }
            className="inline-flex h-14 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-7 text-base font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {t("viewProfile")}
          </button>
          {monitorWaitlistEnabled ? (
            <button type="button" onClick={() => setMonitorOpen(true)}
              className="inline-flex h-14 flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50">
              {tMonitor("button")}
            </button>
          ) : null}
        </div>
      </form>
      {lookupRestored ? <p role="status" className="mt-3 text-center text-sm text-slate-600">{t("lookupRestored")}</p> : null}
      {intentUnavailable ? <p role="alert" className="mt-3 text-center text-sm text-slate-600">{t("intentUnavailable")}</p> : null}

      <div className="mx-auto max-w-xl">
        <p className="text-xs font-semibold text-slate-600">{t("freePlanSummary")}</p>
        <Link
          href={localizedPath(locale, "/pricing")}
          data-plausible-click="pricing_teaser_click"
          data-plausible-section="home_hero"
          className="mt-2 inline-block text-xs font-semibold text-indigo-600 hover:underline"
        >
          {tCta("seePricing")}
        </Link>
        {billingMode !== "free" ? (
          <>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
              <span className="rounded-lg bg-indigo-100 px-3 py-1.5 text-indigo-700">
                {t(billingMode === "pass" ? "billingPass" : "billingCredits")}
              </span>
              <button
                type="button"
                onClick={() => handleBillingModeChange("free")}
                data-plausible-click="profile_billing_free"
                data-plausible-section="profile_tool"
                className="rounded-lg bg-slate-50 px-3 py-1.5 hover:bg-slate-100"
              >
                {t("billingFree")}
              </button>
            </div>
            <PaymentMethodChoice
              value={billingMode === "pass" ? "pass" : "credits"}
              onChange={(method) => handleBillingModeChange(method)}
              currency={currency}
              hideTryOnce
            />
          </>
        ) : null}
      </div>

      {!profileLookupEnabled ? (
        <p role="status" className="mt-3 text-center text-sm text-slate-600">
          {t("lookupDisabled")}
        </p>
      ) : null}

      {canVerify ? turnstileSiteKey && !verificationUnavailable ? (
        <TurnstileWidget
          key={turnstileReset}
          siteKey={turnstileSiteKey}
          onTokenChange={setTurnstileToken}
          onUnavailable={() => {
            setTurnstileToken(null);
            setVerificationUnavailable(true);
          }}
        />
      ) : profileLookupEnabled && verificationUnavailable ? (
        <p role="status" aria-live="polite" className="mt-3 text-center text-xs text-slate-500">
          {t("verificationUnavailable")}
        </p>
      ) : profileLookupEnabled && !turnstileConfigLoaded ? (
        <p role="status" aria-live="polite" className="mt-3 text-center text-xs text-slate-500">
          {t("verificationLoading")}
        </p>
      ) : profileLookupEnabled ? (
        <p role="status" aria-live="polite" className="mt-3 text-center text-xs text-slate-500">
          {t("verificationUnavailable")}
        </p>
      ) : null : null}

      <div ref={resultsRef} className="scroll-mt-24 pt-8">
        {status.type === "loading" ? <LoadingState /> : null}

        {status.type === "success" ? (
          <>
            {status.previewOnly ? (
              <p role="status" className="mb-3 text-center text-sm text-slate-600">{t("cachedPreview")}</p>
            ) : null}
            <ProfileResult profile={status.profile} />
          </>
        ) : null}

        {status.type === "error" && status.code === "AUTH_REQUIRED" ? (
          <div role="alert" className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center shadow-sm">
            <p className="text-sm font-semibold text-amber-900">{status.message ?? t("authRequired")}</p>
            <button
              type="button"
              onClick={() => openLookupSignIn(status.username)}
              className="mt-3 inline-flex rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
            >
              {t("signIn")}
            </button>
          </div>
        ) : null}

        {status.type === "error" && FREE_LIMIT_CODES.has(status.code) ? (
          <ProfileFreeLookupNotice
            currency={currency}
            siteBudgetReached={status.code === "FREE_VIEWER_BUDGET_REACHED"}
            code={status.code}
            freeResetsAt={status.freeResetsAt}
            signedIn={isSignedIn}
            verificationReady={Boolean(turnstileToken) && !verificationUnavailable}
            onSignIn={() => openLookupSignIn(status.username)}
            onUseCredit={() => {
              if (!normalizeInstagramUsername(input)) {
                setStatus({ type: "error", code: "INVALID_USERNAME", username: "" });
                return;
              }
              handleBillingModeChange("credits");
              operationIdRef.current = undefined;
              operationTargetRef.current = undefined;
              void runLookup(input, undefined, "credits", "credits");
            }}
          />
        ) : null}

        {status.type === "error" && status.code === "FREE_VIEWER_LOOKUP_IN_PROGRESS" ? (
          <p role="status" className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center text-sm text-amber-900">{t("lookupInProgress")}</p>
        ) : null}

        {status.type === "error" && status.code !== "AUTH_REQUIRED" && status.code !== "FREE_VIEWER_LOOKUP_IN_PROGRESS" && !FREE_LIMIT_CODES.has(status.code) ? (
          <>
            <ErrorState
              code={status.code}
              onRetry={!isLookupQuotaWall(status.code) && lastUsername ? () => void runLookup(lastUsername) : undefined}
            />
            {isLookupQuotaWall(status.code) ? (
              <div className="mt-3 text-center"><QuotaUpgradeLink tool="profile" code={status.code} currency={currency} /></div>
            ) : null}
          </>
        ) : null}
        {feedbackRequestId && (status.type === "success" || status.type === "error") ? <LookupFeedback key={feedbackRequestId} lookupId={feedbackRequestId} /> : null}
      </div>
      {monitorOpen ? <ProfileMonitorWaitlist trialEnabled={monitorTrialEnabled} initialUsername={input} onClose={() => setMonitorOpen(false)} /> : null}
      {signInTarget && <ProfileLookupSignIn username={signInTarget} googleEnabled={googleSignInEnabled} onClose={() => {
        clearProfileLookupIntent();
        setSignInTarget(null);
      }} />}
    </div>
  );
}
