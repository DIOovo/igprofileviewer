"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import MediaImage from "./MediaImage";
import TurnstileWidget from "./TurnstileWidget";
import ViewerExamples, { publicAccountExamples } from "./ViewerExamples";
import { TURNSTILE_TAGGED_VIEWER_ACTION } from "@/lib/security/turnstile-shared";
import type { TaggedResponse } from "@/lib/tagged/types";

const signInPath = "/auth/sign-in?returnTo=%2Ftagged-viewer";
const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

export default function TaggedViewerTool() {
  const [username, setUsername] = useState("");
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [generation, setGeneration] = useState(0);
  const [verificationUnavailable, setVerificationUnavailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TaggedResponse | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/turnstile/config", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Verification unavailable");
        const data = await response.json() as { siteKey?: string };
        if (!data.siteKey) throw new Error("Missing verification configuration");
        setSiteKey(data.siteKey);
      })
      .catch(() => {
        if (!controller.signal.aborted) setVerificationUnavailable(true);
      });
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setResult(null);
    try {
      const response = await fetch("/api/tagged", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, turnstileToken: token }),
      });
      const answer = await response.json() as TaggedResponse;
      setResult(answer);
    } catch {
      setResult({ ok: false, error: { code: "UNAVAILABLE", message: "The lookup could not be completed. Try again shortly." } });
    } finally {
      inFlight.current = false;
      setLoading(false);
      setToken(null);
      setGeneration((value) => value + 1);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm sm:p-7">
        <label htmlFor="tagged-username" className="font-semibold text-slate-900">Public Instagram username</label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            id="tagged-username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="@username"
            required
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={200}
            className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 text-slate-900"
          />
          <button disabled={!token || loading || !username.trim()} className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-400">
            {loading ? "Checking…" : "View tagged posts"}
          </button>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          One free lookup per UTC day after you <Link href={signInPath} className="font-semibold text-indigo-700 hover:underline">sign in to ScanInsta</Link>.
        </p>
        <div className="mt-4">
          {siteKey ? (
            <TurnstileWidget
              key={generation}
              siteKey={siteKey}
              action={TURNSTILE_TAGGED_VIEWER_ACTION}
              subject="tagged lookup"
              onTokenChange={setToken}
              onUnavailable={() => setVerificationUnavailable(true)}
            />
          ) : null}
          {verificationUnavailable ? <p role="status" className="text-sm text-slate-600">Verification is temporarily unavailable. Refresh the page to try again.</p> : null}
        </div>
      </form>
      <ViewerExamples label="Try a public account" examples={publicAccountExamples} onSelect={setUsername} disabled={loading} />
      {result && !result.ok ? (
        <div role="alert" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-left text-amber-950">
          <p>{result.error.message}</p>
          {result.error.code === "AUTH_REQUIRED" ? <Link className="mt-2 inline-block font-semibold underline" href={signInPath}>Sign in to ScanInsta</Link> : null}
        </div>
      ) : null}
      {result?.ok ? (
        <section className="mt-8 text-left" aria-labelledby="tagged-results-heading">
          <h2 id="tagged-results-heading" className="text-2xl font-bold text-slate-900">Tagged posts for @{result.username}</h2>
          {result.posts.length === 0 ? (
            <p className="mt-3 text-slate-600">The current lookup returned no public tagged posts.</p>
          ) : (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
              {result.posts.map((post) => (
                <li key={post.url} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <a href={post.url} target="_blank" rel="noopener noreferrer" className="block hover:text-indigo-700">
                    <div className="relative aspect-square bg-slate-100">
                      <MediaImage src={post.thumbnailUrl} alt={`Tagged ${post.kind} by @${post.author}`} fill sizes="(min-width: 768px) 256px, 100vw" className="object-cover" />
                    </div>
                    <div className="p-3">
                      <p className="font-semibold">@{post.author}</p>
                      {post.publishedAt ? (
                        <time dateTime={post.publishedAt} className="text-sm text-slate-600">{dateFormat.format(new Date(post.publishedAt))}</time>
                      ) : <p className="text-sm text-slate-600">Date unavailable</p>}
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
