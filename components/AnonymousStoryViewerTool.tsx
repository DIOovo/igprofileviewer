"use client";

import { FormEvent, useEffect, useState } from "react";
import { TURNSTILE_ANONYMOUS_STORY_ACTION } from "@/lib/security/turnstile-shared";
import type { InstagramStoryItem, StoryLookupResponse } from "@/lib/types";
import TurnstileWidget from "./TurnstileWidget";

function formatDuration(seconds: number) {
  return `${Math.round(seconds)}s`;
}

function formatPublishedAt(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function StoryMedia({ story, username }: { story: InstagramStoryItem; username: string }) {
  if (story.mediaType === "video") {
    return (
      <video
        key={story.id}
        src={story.mediaUrl}
        poster={story.thumbnailUrl ?? undefined}
        controls
        controlsList="nodownload"
        playsInline
        preload="metadata"
        className="h-full w-full object-contain"
        aria-label={`Public Instagram Story video from @${username}`}
      />
    );
  }
  return (
    // Story media hosts are signed and dynamic, so the browser loads the verified HTTPS URL directly.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={story.id}
      src={story.mediaUrl}
      alt={`Public Instagram Story image from @${username}`}
      loading="eager"
      className="h-full w-full object-contain"
    />
  );
}

function StoryResult({ result }: { result: Extract<StoryLookupResponse, { ok: true }> }) {
  const [index, setIndex] = useState(0);

  useEffect(() => setIndex(0), [result]);

  if (result.status === "NO_ACTIVE_STORIES") {
    return (
      <div className="mx-auto mt-8 max-w-2xl rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">@{result.account.username}</h2>
        <p className="mt-3 text-sm text-slate-600">No active public stories were found for this account.</p>
      </div>
    );
  }

  const story = result.stories[index];
  const publishedLabel = story.publishedAt ? formatPublishedAt(story.publishedAt) : null;
  const author = story.author;
  return (
    <article className="mx-auto mt-8 max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-lg">
      <header className="flex items-center justify-between gap-4 border-b border-slate-100 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-900">@{author?.username ?? result.account.username}</p>
          {author?.displayName ? <p className="truncate text-xs text-slate-500">{author.displayName}{author.verified ? " · Verified" : ""}</p> : null}
        </div>
        <p className="shrink-0 text-sm font-medium text-slate-500">{index + 1} of {result.stories.length}</p>
      </header>

      <div className="flex aspect-[9/16] max-h-[70vh] items-center justify-center bg-black">
        <StoryMedia story={story} username={result.account.username} />
      </div>

      <div className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
          {publishedLabel && story.publishedAt ? <time dateTime={story.publishedAt}>Posted {publishedLabel}</time> : <span />}
          {story.mediaType === "video" && story.durationSeconds !== null ? <span>{formatDuration(story.durationSeconds)}</span> : null}
        </div>
        {story.caption ? <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600">{story.caption}</p> : null}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setIndex((value) => Math.max(0, value - 1))}
            disabled={index === 0}
            aria-label="Previous Story"
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            onClick={() => setIndex((value) => Math.min(result.stories.length - 1, value + 1))}
            disabled={index === result.stories.length - 1}
            aria-label="Next Story"
            className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            Next
          </button>
        </div>
      </div>
    </article>
  );
}

export default function AnonymousStoryViewerTool() {
  const [username, setUsername] = useState("");
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [verificationUnavailable, setVerificationUnavailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<StoryLookupResponse | null>(null);
  const [widgetGeneration, setWidgetGeneration] = useState(0);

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
    setResult(null);
    if (!username.trim()) {
      setResult({ ok: false, error: { code: "INVALID_USERNAME", message: "Enter a valid Instagram username." } });
      return;
    }
    if (!token) {
      setResult({ ok: false, error: { code: "BOT_VERIFICATION_REQUIRED", message: "Complete the verification before viewing stories." } });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, turnstileToken: token }),
      });
      setResult(await response.json() as StoryLookupResponse);
    } catch {
      setResult({ ok: false, error: { code: "NETWORK_ERROR", message: "We couldn't load the stories right now. Please try again." } });
    } finally {
      setLoading(false);
      setToken(null);
      setWidgetGeneration((value) => value + 1);
    }
  }

  return (
    <div id="story-search" className="mx-auto max-w-3xl scroll-mt-24">
      <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-lg shadow-slate-200/60 sm:flex sm:gap-3">
        <label htmlFor="story-username" className="sr-only">Enter a public username</label>
        <input
          id="story-username"
          name="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          type="text"
          autoComplete="off"
          placeholder="Enter a public username"
          className="h-12 w-full rounded-xl border-0 bg-slate-50 px-4 text-base text-slate-900 outline-none ring-indigo-500 placeholder:text-slate-400 focus:ring-2"
        />
        <button
          type="submit"
          disabled={loading || !siteKey || !token || verificationUnavailable}
          className="mt-3 h-12 w-full rounded-xl bg-indigo-600 px-6 font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:mt-0 sm:w-auto sm:min-w-40"
        >
          {loading ? "Loading stories…" : "View Stories"}
        </button>
      </form>
      <p className="mt-3 text-center text-sm text-slate-500">Works with currently active Stories from public accounts only.</p>
      {siteKey && !verificationUnavailable ? (
        <TurnstileWidget
          key={`stories:${widgetGeneration}`}
          siteKey={siteKey}
          action={TURNSTILE_ANONYMOUS_STORY_ACTION}
          readyMessage="Complete the verification to view stories."
          onTokenChange={setToken}
          onUnavailable={() => setVerificationUnavailable(true)}
        />
      ) : null}
      {verificationUnavailable ? <p role="alert" className="mt-4 text-center text-sm text-amber-700">Verification is temporarily unavailable. Please try again later.</p> : null}
      <div aria-live="polite">
        {loading ? <p role="status" className="mt-6 text-center text-sm text-slate-600">Loading stories…</p> : null}
        {result && !result.ok ? (
          <div role="alert" className="mx-auto mt-6 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">Stories unavailable</p>
            <p className="mt-1">{result.error.message}</p>
            {result.error.pricingUrl ? <a href={result.error.pricingUrl} className="mt-2 inline-flex font-semibold text-indigo-700">See pricing →</a> : null}
          </div>
        ) : null}
        {result?.ok ? <StoryResult result={result} /> : null}
      </div>
    </div>
  );
}
