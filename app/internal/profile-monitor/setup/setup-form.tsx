"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";

type State = "ready" | "pending" | "active" | "stopped" | "feedUnavailable";
type Result = { state: State; username?: string };
type Action = "status" | "bind" | "stop";

async function manage(action: Action, username?: string, signal?: AbortSignal): Promise<Result> {
  const token = window.location.hash.slice(1);
  if (!token) throw new Error("unavailable");
  const response = await fetch("/api/profile-monitor/manage", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, action, username }),
    signal,
  });
  const result = await response.json();
  if (response.ok) return result;
  if (result.state === "invalid" || result.state === "conflict") throw new Error(result.state);
  if (response.status === 400 || response.status === 404) throw new Error("unavailable");
  throw new Error("error");
}

export default function MonitorSetup() {
  const t = useTranslations("profileMonitoring");
  const locale = useLocale();
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    manage("status", undefined, controller.signal).then(setResult).catch((cause) => {
      if (!controller.signal.aborted) setError(cause.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const action = result?.state === "ready" ? "bind" : "stop";
    try {
      setResult(await manage(action, String(form.get("username") ?? "")));
    } catch (cause) {
      if (cause instanceof Error && cause.message === "conflict") {
        await manage("status").then(setResult).catch(() => {});
        setError("conflict");
      } else {
        setError(cause instanceof Error ? cause.message : "error");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const errorKey = error === "unavailable" || error === "invalid" || error === "conflict" ? error : "error";
  return (
    <main lang={locale} className="mx-auto w-full max-w-lg px-5 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-indigo-700">ScanInsta</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">{t("title")}</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">{t("description")}</p>
        {loading && <p role="status" className="mt-5 text-sm">{t("loading")}</p>}
        {error && <p role="alert" className="mt-5 text-sm text-red-700">{t(errorKey)}</p>}
        {result?.state === "ready" && (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-sm font-medium text-slate-800">
              {t("username")}
              <input name="username" required maxLength={200} autoCapitalize="none" spellCheck={false}
                placeholder="@username" className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 px-3" />
            </label>
            <button type="submit" disabled={busy}
              className="min-h-11 w-full rounded-lg bg-indigo-700 px-4 font-semibold text-white disabled:opacity-60">
              {t(busy ? "loading" : "bind")}
            </button>
          </form>
        )}
        {(result?.state === "pending" || result?.state === "active" || result?.state === "feedUnavailable") && (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <p className="text-sm text-slate-800" role="status">{t(result.state, { username: result.username ?? "" })}</p>
            <button type="submit" disabled={busy}
              className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 disabled:opacity-60">
              {t(busy ? "loading" : "stop")}
            </button>
          </form>
        )}
        {result?.state === "stopped" && <p className="mt-6 text-sm text-slate-800" role="status">{t("stopped")}</p>}
      </div>
    </main>
  );
}
