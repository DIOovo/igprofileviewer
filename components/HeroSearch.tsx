"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import type { InstagramProfile, ProfileErrorCode, ViewerBillingMode } from "@/lib/types";
import { fetchProfile } from "@/lib/client";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import { authClient } from "@/lib/auth/client";
import { localizedPath } from "@/lib/auth/paths";
import LoadingState from "./LoadingState";
import ErrorState from "./ErrorState";
import ProfileResult from "./ProfileResult";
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
  | { type: "success"; profile: InstagramProfile }
  | { type: "error"; code: ProfileErrorCode; username: string; message?: string; actionUrl?: string };

export default function HeroSearch({
  profileLookupEnabled,
  currency = "USD",
}: {
  profileLookupEnabled: boolean;
  currency?: Currency;
}) {
  const t = useTranslations("heroSearch");
  const locale = useLocale();
  const { data: session } = authClient.useSession();
  const isSignedIn = Boolean(session?.user);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<Status>({ type: "idle" });
  const [billingMode, setBillingMode] = useState<ViewerBillingMode>("credits");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("credits");
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileConfigLoaded, setTurnstileConfigLoaded] = useState(false);
  const [verificationUnavailable, setVerificationUnavailable] = useState(false);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const resultsRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestInFlightRef = useRef(false);
  const operationIdRef = useRef<string | undefined>(undefined);
  const operationTargetRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (isSignedIn) {
      setBillingMode("free");
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (!profileLookupEnabled) return;
    fetch("/api/turnstile/config", { cache: "no-store" })
      .then(async (response) => {
        const payload = (await response.json()) as {
          siteKey?: unknown;
          verificationRequired?: unknown;
        };
        if (!response.ok || payload.verificationRequired !== true) {
          throw new Error("Turnstile configuration unavailable");
        }
        setTurnstileSiteKey(
          typeof payload.siteKey === "string" ? payload.siteKey : null,
        );
      })
      .catch(() => {
        setVerificationUnavailable(true);
      })
      .finally(() => setTurnstileConfigLoaded(true));
  }, [profileLookupEnabled]);

  async function runLookup(raw: string, operationId = operationIdRef.current) {
    if (!profileLookupEnabled) return;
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
    setStatus({ type: "loading", username });
    try {
      const data = await fetchProfile(raw, token, billingMode, paymentMethod, operationId);
      if (data.ok) {
        setStatus({ type: "success", profile: data.profile });
        if (billingMode === "pass") {
          operationIdRef.current = undefined;
          operationTargetRef.current = undefined;
          notifyEntitlementsChanged();
        }
      } else {
        setStatus({
          type: "error",
          code: data.error.code,
          username,
          message: data.error.message,
          actionUrl: data.error.actionUrl,
        });
      }
    } catch {
      setStatus({ type: "error", code: "NETWORK", username });
    } finally {
      requestInFlightRef.current = false;
      setTurnstileReset((value) => value + 1);
    }

    requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profileLookupEnabled) return;
    const target = normalizeInstagramUsername(input);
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
      <form
        id="search"
        onSubmit={handleSubmit}
        className="mx-auto flex w-full max-w-xl flex-col gap-3 sm:flex-row"
      >
        <div className="relative flex-1">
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
        <button
          type="submit"
          disabled={
            !profileLookupEnabled ||
            status.type === "loading" ||
            !turnstileToken ||
            verificationUnavailable
          }
          className="inline-flex h-14 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-7 text-base font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {t("viewProfile")}
        </button>
      </form>

      <div className="mx-auto max-w-xl">
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="sr-only">{t("billingLabel")}</legend>
          <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{t("billingLabel")}</span>
          {(["free", "credits", "pass"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => handleBillingModeChange(option)}
              aria-pressed={billingMode === option}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${billingMode === option ? "bg-indigo-100 text-indigo-700" : "bg-slate-50 text-slate-600 hover:bg-slate-100"}`}
            >
              {t(option === "free" ? "billingFree" : option === "credits" ? "billingCredits" : "billingPass")}
            </button>
          ))}
        </fieldset>
        {billingMode !== "free" ? (
          <PaymentMethodChoice
            value={billingMode === "pass" ? "pass" : "credits"}
            onChange={(method) => handleBillingModeChange(method)}
            currency={currency}
            directPassCheckout
          />
        ) : null}
      </div>

      {!profileLookupEnabled ? (
        <p role="status" className="mt-3 text-center text-sm text-slate-600">
          {t("lookupDisabled")}
        </p>
      ) : null}

      {profileLookupEnabled && turnstileSiteKey && !verificationUnavailable ? (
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
      ) : null}

      <div ref={resultsRef} className="scroll-mt-24 pt-8">
        {status.type === "loading" ? <LoadingState /> : null}

        {status.type === "success" ? (
          <ProfileResult profile={status.profile} />
        ) : null}

        {status.type === "error" && status.code === "AUTH_REQUIRED" ? (
          <div role="alert" className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center shadow-sm">
            <p className="text-sm font-semibold text-amber-900">{status.message ?? t("authRequired")}</p>
            <a
              href={status.actionUrl ?? `${localizedPath(locale, "/auth/sign-in")}?returnTo=${encodeURIComponent(localizedPath(locale, "/"))}`}
              className="mt-3 inline-flex rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
            >
              {t("signIn")}
            </a>
          </div>
        ) : null}

        {status.type === "error" && (status.code === "FREE_VIEWER_DAILY_LIMIT_REACHED" || status.code === "FREE_VIEWER_BUDGET_REACHED") ? (
          <div role="alert" className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center shadow-sm">
            <p className="text-sm text-amber-900">{status.message ?? t("freeUsed")}</p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  handleBillingModeChange("credits");
                  setStatus({ type: "idle" });
                }}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
              >
                {t("useCredits")}
              </button>
              <button
                type="button"
                onClick={() => {
                  handleBillingModeChange("pass");
                  setStatus({ type: "idle" });
                }}
                className="rounded-lg border border-indigo-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 transition-colors hover:bg-indigo-50"
              >
                {t("usePass")}
              </button>
            </div>
          </div>
        ) : null}

        {status.type === "error" && status.code !== "AUTH_REQUIRED" && status.code !== "FREE_VIEWER_DAILY_LIMIT_REACHED" && status.code !== "FREE_VIEWER_BUDGET_REACHED" ? (
          <ErrorState
            code={status.code}
            onRetry={lastUsername ? () => void runLookup(lastUsername) : undefined}
          />
        ) : null}
      </div>
    </div>
  );
}
