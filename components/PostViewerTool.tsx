"use client";

import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";
import TurnstileWidget from "./TurnstileWidget";
import { TURNSTILE_POST_VIEWER_ACTION } from "@/lib/security/turnstile-shared";
import type { InstagramPostDetail, PostLookupResponse } from "@/lib/types";

function Result({ post }: { post: InstagramPostDetail }) {
  const imageUrl = post.thumbnailUrl ?? post.mediaUrl;
  return (
    <article className="mx-auto mt-8 max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm">
      {imageUrl ? (
        <div className="relative aspect-square bg-slate-100">
          <Image src={imageUrl} alt={`Public Instagram post by @${post.authorUsername}`} fill unoptimized className="object-cover" />
        </div>
      ) : null}
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-slate-900">@{post.authorUsername}</p>
          {post.publishedAt ? <time className="text-sm text-slate-500" dateTime={post.publishedAt}>{new Date(post.publishedAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}</time> : null}
        </div>
        {post.caption ? <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-600">{post.caption}</p> : null}
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
          <div><dt className="text-xs uppercase tracking-wide text-slate-400">Likes</dt><dd className="mt-1 font-semibold text-slate-900">{post.likeCount?.toLocaleString("en-US") ?? "Not available"}</dd></div>
          <div><dt className="text-xs uppercase tracking-wide text-slate-400">Comments</dt><dd className="mt-1 font-semibold text-slate-900">{post.commentCount?.toLocaleString("en-US") ?? "Not available"}</dd></div>
        </dl>
      </div>
    </article>
  );
}

export default function PostViewerTool() {
  const [input, setInput] = useState("");
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [verificationUnavailable, setVerificationUnavailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PostLookupResponse | null>(null);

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
    if (!/^https:\/\/(?:www\.)?instagram\.com\/(?:p|reel|tv)\/[A-Za-z0-9_-]+\/?(?:\?.*)?$/.test(input.trim())) {
      setResult({ ok: false, error: { code: "INVALID_POST_URL", message: "Enter a valid Instagram post or Reel URL." } });
      return;
    }
    if (!token) {
      setResult({ ok: false, error: { code: "BOT_VERIFICATION_REQUIRED", message: "Complete the verification before viewing the post." } });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input, turnstileToken: token }),
      });
      setResult(await response.json() as PostLookupResponse);
      setToken(null);
    } catch {
      setResult({ ok: false, error: { code: "NETWORK_ERROR", message: "The post provider is temporarily unavailable." } });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div id="post-search" className="mx-auto max-w-3xl scroll-mt-24">
      <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-lg shadow-slate-200/60 sm:flex sm:gap-3">
        <label htmlFor="post-url" className="sr-only">Paste an Instagram post link</label>
        <input id="post-url" value={input} onChange={(event) => setInput(event.target.value)} type="url" inputMode="url" placeholder="Paste an Instagram post link" className="h-12 w-full rounded-xl border-0 bg-slate-50 px-4 text-base text-slate-900 outline-none ring-indigo-500 placeholder:text-slate-400 focus:ring-2" />
        <button type="submit" disabled={loading || !siteKey || !token || verificationUnavailable} className="mt-3 h-12 w-full rounded-xl bg-indigo-600 px-6 font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:mt-0 sm:w-auto sm:min-w-32">
          {loading ? "Loading..." : "View Post"}
        </button>
      </form>
      <p className="mt-3 text-center text-sm text-slate-500">Works with public posts only.</p>
      {siteKey && !verificationUnavailable ? <TurnstileWidget siteKey={siteKey} action={TURNSTILE_POST_VIEWER_ACTION} subject="post" onTokenChange={setToken} onUnavailable={() => setVerificationUnavailable(true)} /> : null}
      {verificationUnavailable ? <p role="alert" className="mt-4 text-center text-sm text-amber-700">Verification is temporarily unavailable. Please try again later.</p> : null}
      {result && !result.ok ? <div role="alert" className="mx-auto mt-6 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p className="font-semibold">Post unavailable</p><p className="mt-1">{result.error.message}</p>{result.error.pricingUrl ? <a href={result.error.pricingUrl} className="mt-2 inline-block font-semibold text-indigo-700">See pricing →</a> : null}</div> : null}
      {result?.ok ? <Result post={result.post} /> : null}
    </div>
  );
}
