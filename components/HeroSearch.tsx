"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { InstagramProfile, ProfileErrorCode } from "@/lib/types";
import { fetchProfile } from "@/lib/client";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import LoadingState from "./LoadingState";
import ErrorState from "./ErrorState";
import ProfileResult from "./ProfileResult";
import TurnstileWidget from "./TurnstileWidget";

type Status =
  | { type: "idle" }
  | { type: "loading"; username: string }
  | { type: "success"; profile: InstagramProfile }
  | { type: "error"; code: ProfileErrorCode; username: string };

export default function HeroSearch({ profileLookupEnabled }: { profileLookupEnabled: boolean }) {
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<Status>({ type: "idle" });
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileConfigLoaded, setTurnstileConfigLoaded] = useState(false);
  const [verificationPrompted, setVerificationPrompted] = useState(false);
  const [verificationUnavailable, setVerificationUnavailable] = useState(false);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const resultsRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestInFlightRef = useRef(false);

  useEffect(() => {
    if (!profileLookupEnabled) return;
    fetch("/api/turnstile/config", { cache: "no-store" })
      .then(async (response) => {
        const payload = (await response.json()) as {
          siteKey?: unknown;
          verificationRequired?: unknown;
        };
        if (!response.ok || typeof payload.verificationRequired !== "boolean") {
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

  useEffect(() => {
    if (
      !verificationPrompted ||
      turnstileSiteKey ||
      verificationUnavailable
    ) {
      return;
    }
    if (turnstileConfigLoaded) {
      setVerificationUnavailable(true);
      return;
    }
    const timeout = setTimeout(() => setVerificationUnavailable(true), 2_000);
    return () => clearTimeout(timeout);
  }, [
    verificationPrompted,
    turnstileSiteKey,
    verificationUnavailable,
    turnstileConfigLoaded,
  ]);

  async function runLookup(raw: string) {
    if (!profileLookupEnabled) return;
    if (requestInFlightRef.current) return;
    const username = normalizeInstagramUsername(raw);
    if (!username) {
      setStatus({ type: "error", code: "INVALID_USERNAME", username: "" });
      return;
    }
    if (verificationPrompted && !turnstileToken && !verificationUnavailable) {
      setStatus({
        type: "error",
        code: "BOT_VERIFICATION_REQUIRED",
        username,
      });
      return;
    }

    const token = turnstileToken ?? "";
    requestInFlightRef.current = true;
    if (token) setTurnstileToken(null);
    setStatus({ type: "loading", username });
    try {
      const data = await fetchProfile(raw, token, verificationUnavailable);
      if (data.ok) {
        setStatus({ type: "success", profile: data.profile });
      } else {
        if (data.error.code === "BOT_VERIFICATION_REQUIRED") {
          setVerificationPrompted(true);
        }
        setStatus({ type: "error", code: data.error.code, username });
      }
    } catch {
      setStatus({ type: "error", code: "NETWORK", username });
    } finally {
      requestInFlightRef.current = false;
      if (token) {
        setTurnstileReset((value) => value + 1);
      }
    }

    requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profileLookupEnabled) return;
    void runLookup(input);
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
            placeholder="Enter an Instagram username"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="h-14 w-full rounded-xl border border-slate-200 bg-white pl-12 pr-4 text-base text-slate-900 shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            aria-label="Enter an Instagram username"
          />
        </div>
        <button
          type="submit"
          disabled={!profileLookupEnabled || status.type === "loading"}
          className="inline-flex h-14 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-7 text-base font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          View Profile
        </button>
      </form>

      {!profileLookupEnabled ? (
        <p role="status" className="mt-3 text-center text-sm text-slate-600">
          Profile lookup is temporarily unavailable. We&apos;re making improvements and will be back soon.
        </p>
      ) : null}

      {profileLookupEnabled && verificationPrompted && turnstileSiteKey && !verificationUnavailable ? (
        <TurnstileWidget
          key={turnstileReset}
          siteKey={turnstileSiteKey}
          onTokenChange={setTurnstileToken}
          onUnavailable={() => setVerificationUnavailable(true)}
        />
      ) : profileLookupEnabled && verificationPrompted && verificationUnavailable ? (
        <p role="status" aria-live="polite" className="mt-3 text-center text-xs text-slate-500">
          Verification is unavailable. You can try again with a limited lookup.
        </p>
      ) : profileLookupEnabled && verificationPrompted ? (
        <p role="status" aria-live="polite" className="mt-3 text-center text-xs text-slate-500">
          Loading verification...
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
