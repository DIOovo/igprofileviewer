"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import type { InstagramProfile, ProfileErrorCode } from "@/lib/types";
import { fetchProfile } from "@/lib/client";
import { normalizeInstagramUsername } from "@/lib/profile/username";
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
  | { type: "error"; code: ProfileErrorCode; username: string };

export default function HeroSearch({
  profileLookupEnabled,
  currency = "USD",
}: {
  profileLookupEnabled: boolean;
  currency?: Currency;
}) {
  const t = useTranslations("heroSearch");
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<Status>({ type: "idle" });
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileConfigLoaded, setTurnstileConfigLoaded] = useState(false);
  const [verificationUnavailable, setVerificationUnavailable] = useState(false);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("credits");
  const resultsRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestInFlightRef = useRef(false);
  const operationIdRef = useRef<string | undefined>(undefined);
  const operationTargetRef = useRef<string | undefined>(undefined);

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
      const data = await fetchProfile(raw, token, paymentMethod, operationId);
      if (data.ok) {
        setStatus({ type: "success", profile: data.profile });
        if (paymentMethod === "pass") {
          operationIdRef.current = undefined;
          operationTargetRef.current = undefined;
          notifyEntitlementsChanged();
        }
      } else {
        setStatus({ type: "error", code: data.error.code, username });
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
    if (paymentMethod === "pass" && target) {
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
        <PaymentMethodChoice
          value={paymentMethod}
          onChange={setPaymentMethod}
          currency={currency}
          directPassCheckout
        />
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

        {status.type === "error" ? (
          <ErrorState
            code={status.code}
            onRetry={lastUsername ? () => void runLookup(lastUsername) : undefined}
          />
        ) : null}
      </div>
    </div>
  );
}
