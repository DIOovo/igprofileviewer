"use client";

import { useEffect, useState, type SyntheticEvent } from "react";
import { authClient } from "@/lib/auth/client";
import type { AuthReturnTo } from "@/lib/auth/paths";

const SEND_ERROR = "We couldn't send the verification code. Please try again.";
const VERIFY_ERROR = "That verification code is invalid or expired.";
const RESEND_COOLDOWN_SECONDS = 60;

export default function EmailOtpSignIn({ returnTo = "/" }: { returnTo?: AuthReturnTo }) {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [phase, setPhase] = useState<"email" | "otp">("email");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState("");
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setInterval(() => {
      setResendIn((seconds) => (seconds <= 1 ? 0 : seconds - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendIn]);

  function startCooldown() {
    setResendIn(RESEND_COOLDOWN_SECONDS);
  }

  async function handleSend(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = email.trim();
    if (!normalizedEmail) return;
    setStatus("loading");
    setMessage("");
    try {
      const { error } = await authClient.emailOtp.sendVerificationOtp({
        email: normalizedEmail,
        type: "sign-in",
      });
      if (error) {
        setStatus("error");
        setMessage(SEND_ERROR);
        return;
      }
      setStatus("idle");
      startCooldown();
      setPhase("otp");
    } catch {
      setStatus("error");
      setMessage(SEND_ERROR);
    }
  }

  async function handleVerify(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedOtp = otp.trim();
    if (!normalizedOtp) return;
    setStatus("loading");
    setMessage("");
    try {
      const { error } = await authClient.signIn.emailOtp({
        email: email.trim(),
        otp: normalizedOtp,
      });
      if (error) {
        setStatus("error");
        setMessage(VERIFY_ERROR);
        return;
      }
      // Session cookie has been written by the authClient response. Navigate
      // to /auth/complete so the server maps the user into app_users.
      const completionUrl = returnTo === "/"
        ? "/auth/complete"
        : `/auth/complete?returnTo=${encodeURIComponent(returnTo)}`;
      window.location.assign(completionUrl);
    } catch {
      setStatus("error");
      setMessage(VERIFY_ERROR);
    }
  }

  if (phase === "otp") {
    return (
      <form onSubmit={handleVerify} className="mt-8 space-y-4">
        <p className="text-sm text-slate-600">
          We sent a verification code to <span className="font-medium">{email.trim()}</span>
        </p>

        <div>
          <label
            htmlFor="otp-input"
            className="block text-sm font-medium text-slate-700"
          >
            Verification code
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
          {status === "loading" ? "Verifying…" : "Verify & sign in"}
        </button>

        <button
          type="button"
          disabled={resendIn > 0}
          onClick={() => {
            setPhase("email");
            setOtp("");
            setStatus("idle");
            setMessage("");
          }}
          className="w-full text-sm font-medium text-indigo-600 hover:text-indigo-700 disabled:cursor-not-allowed disabled:text-slate-400"
        >
          {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
        </button>

        {status === "error" ? (
          <p role="alert" className="text-sm text-red-600">
            {message}
          </p>
        ) : null}
      </form>
    );
  }

  return (
    <form onSubmit={handleSend} className="mt-8 space-y-4">
      <div>
        <label
          htmlFor="email-input"
          className="block text-sm font-medium text-slate-700"
        >
          Email address
        </label>
        <input
          id="email-input"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
      </div>

      <button
        type="submit"
        disabled={status === "loading"}
        className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status === "loading" ? "Sending…" : "Send code"}
      </button>

      {status === "error" ? (
        <p role="alert" className="text-sm text-red-600">
          {message}
        </p>
      ) : null}
    </form>
  );
}
