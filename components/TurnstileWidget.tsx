"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { TURNSTILE_PROFILE_VIEWER_ACTION } from "@/lib/security/turnstile-shared";

type WidgetState = "loading" | "ready" | "verified" | "expired" | "error";

interface TurnstileApi {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      theme: "auto";
      size: "flexible";
      retry: "auto";
      "refresh-expired": "auto";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "timeout-callback": () => void;
      "error-callback": () => void;
    },
  ): string;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export default function TurnstileWidget({
  siteKey,
  onTokenChange,
}: {
  siteKey: string;
  onTokenChange: (token: string | null) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  const [state, setState] = useState<WidgetState>("loading");

  useEffect(() => {
    onTokenChangeRef.current = onTokenChange;
  }, [onTokenChange]);

  const renderWidget = useCallback(() => {
    if (!containerRef.current || !window.turnstile || widgetIdRef.current) return;
    try {
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        action: TURNSTILE_PROFILE_VIEWER_ACTION,
        theme: "auto",
        size: "flexible",
        retry: "auto",
        "refresh-expired": "auto",
        callback: (token) => {
          onTokenChangeRef.current(token);
          setState("verified");
        },
        "expired-callback": () => {
          onTokenChangeRef.current(null);
          setState("expired");
        },
        "timeout-callback": () => {
          onTokenChangeRef.current(null);
          setState("expired");
        },
        "error-callback": () => {
          onTokenChangeRef.current(null);
          setState("error");
        },
      });
      setState("ready");
    } catch {
      onTokenChangeRef.current(null);
      setState("error");
    }
  }, [siteKey]);

  useEffect(
    () => () => {
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
      }
    },
    [],
  );

  const copy = {
    loading: "Loading verification...",
    ready: "Complete the verification to view a profile.",
    verified: "Verification complete.",
    expired: "Verification expired. Complete the refreshed challenge.",
    error: "Verification could not load. Refresh the page and try again.",
  }[state];

  return (
    <div className="mx-auto mt-4 max-w-xl">
      <Script
        id="cloudflare-turnstile"
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={renderWidget}
        onError={() => {
          onTokenChangeRef.current(null);
          setState("error");
        }}
      />
      <div ref={containerRef} className="min-h-[65px] w-full" />
      <p id="turnstile-help" role="status" className="mt-1 text-center text-xs text-slate-500">
        {copy}
      </p>
    </div>
  );
}
