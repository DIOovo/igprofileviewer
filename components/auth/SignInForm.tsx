"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { authClient } from "@/lib/auth/client";
import { authCompletionPath, localizedPath, lookupToolForAuthReturnTo, type AuthReturnTo } from "@/lib/auth/paths";
import { trackPvuv } from "@/lib/pvuv/client";
import { TRACKING_EVENTS, trackPlausible } from "@/lib/tracking";

const RESEND_COOLDOWN_SECONDS = 60;

function requestFailureCategory(error: unknown) {
  return error && typeof error === "object" && "status" in error && typeof error.status === "number" && error.status >= 400
    ? "rejected"
    : "request_error";
}

export default function SignInForm({
  returnTo = "/",
  inline = false,
  googleEnabled = false,
  googleRedirectError = false,
}: {
  returnTo?: AuthReturnTo;
  inline?: boolean;
  googleEnabled?: boolean;
  googleRedirectError?: boolean;
}) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const tool = lookupToolForAuthReturnTo(returnTo);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [phase, setPhase] = useState<"email" | "otp">("email");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [googleStatus, setGoogleStatus] = useState<"idle" | "loading" | "error">(
    googleRedirectError ? "error" : "idle",
  );
  const [resendIn, setResendIn] = useState(0);
  const emailStarted = useRef(false);
  const busy = status === "loading" || googleStatus === "loading";

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setInterval(() => {
      setResendIn((seconds) => (seconds <= 1 ? 0 : seconds - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendIn]);

  function reportOtp(
    event: "login_otp_send" | "login_otp_verify",
    outcome: "started" | "success" | "failed",
    errorCategory?: "rejected" | "request_error",
  ) {
    trackPvuv(event, {
      outcome,
      locale,
      source: tool ? "lookup" : "sign_in",
      ...(tool ? { tool } : {}),
      ...(errorCategory ? { error_category: errorCategory } : {}),
    });
  }

  function reportEmailStarted(value: string) {
    if (!inline || emailStarted.current || !value.trim()) return;
    emailStarted.current = true;
    trackPlausible(TRACKING_EVENTS.profileSignInEmailStarted, { locale, tool: "profile", source: "home" });
  }

  async function handleGoogleSignIn() {
    if (busy) return;
    setGoogleStatus("loading");
    const callbackURL = new URL(authCompletionPath(returnTo), window.location.origin);
    const errorCallbackURL = new URL(localizedPath(locale, "/auth/sign-in"), window.location.origin);
    errorCallbackURL.searchParams.set("returnTo", returnTo);
    errorCallbackURL.searchParams.set("google", "failed");
    try {
      const { data, error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: callbackURL.href,
        errorCallbackURL: errorCallbackURL.href,
      });
      setGoogleStatus(error || !data?.url ? "error" : "idle");
    } catch {
      setGoogleStatus("error");
    }
  }

  async function handleSend(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = email.trim();
    if (!normalizedEmail || busy) return;
    reportEmailStarted(normalizedEmail);
    setStatus("loading");
    reportOtp("login_otp_send", "started");
    try {
      const { error } = await authClient.emailOtp.sendVerificationOtp({
        email: normalizedEmail,
        type: "sign-in",
      });
      if (error) {
        reportOtp("login_otp_send", "failed", "rejected");
        setStatus("error");
        return;
      }
      reportOtp("login_otp_send", "success");
      setStatus("idle");
      setResendIn(RESEND_COOLDOWN_SECONDS);
      setPhase("otp");
    } catch (error) {
      reportOtp("login_otp_send", "failed", requestFailureCategory(error));
      setStatus("error");
    }
  }

  async function handleVerify(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedOtp = otp.trim();
    if (!normalizedOtp || status === "loading") return;
    setStatus("loading");
    reportOtp("login_otp_verify", "started");
    try {
      const { error } = await authClient.signIn.emailOtp({
        email: email.trim(),
        otp: normalizedOtp,
      });
      if (error) {
        reportOtp("login_otp_verify", "failed", "rejected");
        setStatus("error");
        return;
      }
    } catch (error) {
      reportOtp("login_otp_verify", "failed", requestFailureCategory(error));
      setStatus("error");
      return;
    }
    reportOtp("login_otp_verify", "success");
    window.location.assign(authCompletionPath(returnTo));
  }

  if (phase === "otp") {
    return (
      <form onSubmit={handleVerify} className={inline ? "mt-5 space-y-4" : "mt-8 space-y-4"}>
        <p className="text-sm text-slate-600">
          {t.rich("codeSent", { address: email.trim(), email: (chunks) => <span className="font-medium">{chunks}</span> })}
        </p>

        <div>
          <label
            htmlFor="otp-input"
            className="block text-sm font-medium text-slate-700"
          >
            {t("verificationCode")}
          </label>
          <input
            id="otp-input"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            value={otp}
            onChange={(event) => setOtp(event.target.value)}
            placeholder="000000"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-center text-lg tracking-[0.5em] text-slate-900 placeholder:tracking-normal placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <button
          type="submit"
          disabled={status === "loading"}
          className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {t(status === "loading" ? "verifyingCode" : "verifyAndSignIn")}
        </button>

        <button
          type="button"
          disabled={resendIn > 0}
          onClick={() => {
            setPhase("email");
            setOtp("");
            setStatus("idle");
          }}
          className="w-full text-sm font-medium text-indigo-600 hover:text-indigo-700 disabled:cursor-not-allowed disabled:text-slate-400"
        >
          {resendIn > 0 ? t("resendCodeIn", { seconds: resendIn }) : t("resendCode")}
        </button>

        {status === "error" ? (
          <p role="alert" className="text-sm text-red-600">
            {t("verifyError")}
          </p>
        ) : null}
      </form>
    );
  }

  return (
    <form onSubmit={handleSend} className={inline ? "mt-5 space-y-4" : "mt-8 space-y-4"}>
      {googleEnabled && (
        <>
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={busy}
            className="flex min-h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-[#747775] bg-white px-3 text-sm font-medium text-[#1f1f1f] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Image src="/google-g.png" alt="" width={18} height={18} unoptimized />
            {t(googleStatus === "loading" ? "googleSignInPending" : "continueWithGoogle")}
          </button>
          {googleStatus === "error" && (
            <p role="alert" className="text-sm text-red-600">{t("googleSignInError")}</p>
          )}
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
            {t("orUseEmail")}
            <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />
          </div>
        </>
      )}
      <div>
        <label
          htmlFor="email-input"
          className="block text-sm font-medium text-slate-700"
        >
          {t("emailLabel")}
        </label>
        <input
          id="email-input"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            reportEmailStarted(event.target.value);
          }}
          placeholder={t("emailPlaceholder")}
          className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
      </div>

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {t(status === "loading" ? "sendingCode" : inline ? "emailLookupCode" : "sendCode")}
      </button>

      {status === "error" ? (
        <p role="alert" className="text-sm text-red-600">
          {t("sendCodeError")}
        </p>
      ) : null}
    </form>
  );
}
