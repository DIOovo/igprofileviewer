"use client";

import QuotaUpgradeLink from "./QuotaUpgradeLink";
import ViewerPricingTeaser from "./ViewerPricingTeaser";
import ViewerExamples from "./ViewerExamples";
import { isLookupQuotaWall } from "@/lib/analytics/lookup-quota";

import LookupFeedback from "./LookupFeedback";
import { trackLookupResult, trackPvuv } from "@/lib/pvuv/client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import TurnstileWidget from "./TurnstileWidget";
import { TURNSTILE_POST_VIEWER_ACTION } from "@/lib/security/turnstile-shared";
import type { InstagramPostDetail, PostLookupResponse, ViewerBillingMode } from "@/lib/types";
import PaymentMethodChoice, {
  createPassOperationId,
  notifyEntitlementsChanged,
} from "./PaymentMethodChoice";
import type { Currency } from "@/lib/currency";
import type { PaymentMethod } from "@/lib/entitlements/payment-method";
import MediaImage from "./MediaImage";
import MediaVideo from "./MediaVideo";
import EntitlementNotice from "./EntitlementNotice";
import { authClient } from "@/lib/auth/client";
import { localizedPath } from "@/lib/auth/paths";
import { isEntitlementMissing, useEntitlementSummary } from "./useEntitlementGate";

const postExamples = [
  { label: "@nasa", value: "https://www.instagram.com/p/DgqSvVqn29N/" },
  { label: "@nasahubble", value: "https://www.instagram.com/p/DhTCEx6Frq1/" },
  { label: "@nasawebb", value: "https://www.instagram.com/p/DhF9UgWjMmZ/" },
];

function Result({ post, t, locale }: { post: InstagramPostDetail; t: (key: string) => string; locale: string }) {
  const imageUrl = post.mediaUrl ?? post.thumbnailUrl;
  return (
    <article className="mx-auto mt-8 max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm">
      {post.mediaType === "video" && post.mediaUrl ? (
        <div className="relative aspect-square bg-slate-900">
          <MediaVideo
            src={post.mediaUrl}
            poster={post.thumbnailUrl}
            label={`Public Instagram video by @${post.authorUsername}`}
            className="h-full w-full object-contain"
            fallbackClassName="flex h-full w-full items-center justify-center bg-slate-900 text-slate-400"
          />
        </div>
      ) : imageUrl ? (
        <div className="relative aspect-square bg-slate-100">
          <MediaImage
            src={imageUrl}
            alt={`Public Instagram post by @${post.authorUsername}`}
            fill
            sizes="(min-width: 768px) 672px, 100vw"
            className="object-cover"
          />
        </div>
      ) : null}
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-slate-900">@{post.authorUsername}</p>
          {post.publishedAt ? <time className="text-sm text-slate-500" dateTime={post.publishedAt}>{new Date(post.publishedAt).toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" })}</time> : null}
        </div>
        {post.caption ? <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-600">{post.caption}</p> : null}
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
          <div><dt className="text-xs uppercase tracking-wide text-slate-400">{t("tool.likesLabel")}</dt><dd className="mt-1 font-semibold text-slate-900">{post.likeCount?.toLocaleString(locale) ?? t("tool.notAvailable")}</dd></div>
          <div><dt className="text-xs uppercase tracking-wide text-slate-400">{t("tool.commentsLabel")}</dt><dd className="mt-1 font-semibold text-slate-900">{post.commentCount?.toLocaleString(locale) ?? t("tool.notAvailable")}</dd></div>
        </dl>
      </div>
    </article>
  );
}

export default function PostViewerTool({ currency = "USD" }: { currency?: Currency } = {}) {
  const t = useTranslations("postViewer");
  const entitlementT = useTranslations("entitlement");
  const locale = useLocale();
  const { data: session } = authClient.useSession();
  const isSignedIn = Boolean(session?.user);
  const [input, setInput] = useState("");
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [verificationUnavailable, setVerificationUnavailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedbackRequestId, setFeedbackRequestId] = useState<string | null>(null);
  const [result, setResult] = useState<PostLookupResponse | null>(null);
  const [billingMode, setBillingMode] = useState<ViewerBillingMode>("free");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("credits");
  const operationIdRef = useRef<string | undefined>(undefined);
  const operationTargetRef = useRef<string | undefined>(undefined);
  const entitlement = useEntitlementSummary();
  const [entitlementMissing, setEntitlementMissing] = useState(false);

  useEffect(() => {
    if (isSignedIn) {
      setBillingMode("free");
    }
  }, [isSignedIn]);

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
    trackPvuv("lookup_submit", { tool: "post" });
    setFeedbackRequestId(null);
    setResult(null);
    setEntitlementMissing(false);
    if (!/^https:\/\/(?:www\.)?instagram\.com\/(?:p|reel|tv)\/[A-Za-z0-9_-]+\/?(?:\?.*)?$/.test(input.trim())) {
      setResult({ ok: false, error: { code: "INVALID_POST_URL", message: "Enter a valid Instagram post or Reel URL." } });
      return;
    }
    if (billingMode !== "free" && isEntitlementMissing(entitlement)) {
      setEntitlementMissing(true);
      return;
    }
    if (!token) {
      setResult({ ok: false, error: { code: "BOT_VERIFICATION_REQUIRED", message: "Complete the verification before viewing the post." } });
      return;
    }

    setLoading(true);
    const target = input.trim();
    if (billingMode === "pass") {
      if (!operationIdRef.current || operationTargetRef.current !== target) {
        operationIdRef.current = createPassOperationId(paymentMethod);
        operationTargetRef.current = target;
      }
    } else {
      operationIdRef.current = undefined;
      operationTargetRef.current = undefined;
    }
    const operationId = operationIdRef.current;
    try {
      trackPvuv("lookup_started", { tool: "post" });
      const response = await fetch("/api/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input,
          turnstileToken: token,
          billingMode,
          paymentMethod: billingMode === "free" ? undefined : paymentMethod,
          operationId,
        }),
      });
      const next = await response.json() as PostLookupResponse;
      setFeedbackRequestId(response.headers.get("X-Lookup-Feedback-Id"));
      setResult(next);
      trackLookupResult("post", next);
      if (next.ok && billingMode === "pass") {
        operationIdRef.current = undefined;
        operationTargetRef.current = undefined;
        notifyEntitlementsChanged();
      }
      setToken(null);
    } catch {
      trackPvuv("lookup_failed", { tool: "post", error_code: "NETWORK_ERROR" });
      setResult({ ok: false, error: { code: "NETWORK_ERROR", message: "The post provider is temporarily unavailable." } });
    } finally {
      setLoading(false);
    }
  }

  function handleBillingModeChange(mode: ViewerBillingMode) {
    setBillingMode(mode);
    if (mode === "credits" || mode === "pass") {
      setPaymentMethod(mode);
    }
  }

  const signInHref = `${localizedPath(locale, "/auth/sign-in")}?returnTo=${encodeURIComponent(localizedPath(locale, "/post-viewer"))}`;

  const notice = <p className="mt-3 text-center text-sm text-slate-500">{t("tool.notice")}</p>;

  return (
    <div id="post-search" className="mx-auto max-w-3xl scroll-mt-24">
      <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-lg shadow-slate-200/60 sm:flex sm:gap-3">
        <label htmlFor="post-url" className="sr-only">{t("tool.label")}</label>
        <input id="post-url" value={input} onChange={(event) => setInput(event.target.value)} type="url" inputMode="url" placeholder={t("tool.placeholder")} className="h-12 w-full rounded-xl border-0 bg-slate-50 px-4 text-base text-slate-900 outline-none ring-indigo-500 placeholder:text-slate-400 focus:ring-2" />
        <button type="submit" data-plausible-click="post_lookup_submit" data-plausible-section="post_tool" disabled={loading || !siteKey || verificationUnavailable} className="mt-3 h-12 w-full rounded-xl bg-indigo-600 px-6 font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:mt-0 sm:w-auto sm:min-w-32">
          {loading ? t("tool.buttonLoading") : t("tool.buttonReady")}
        </button>
      </form>
      {locale === "en" ? (
        <>
          <ViewerExamples label="Try a public post" examples={postExamples} onSelect={setInput} disabled={loading} />
          <ViewerPricingTeaser section="post_viewer_hero" />
          {notice}
        </>
      ) : null}
      <fieldset className="mt-3 flex flex-wrap items-center gap-2">
        <legend className="sr-only">{t("tool.billingLabel")}</legend>
        {locale !== "en" ? (
          <span aria-hidden="true" className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{t("tool.billingLabel")}</span>
        ) : null}
        {(["free", "credits"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => handleBillingModeChange(option)}
            data-plausible-click={`post_billing_${option}`}
            data-plausible-section="post_tool"
            aria-pressed={billingMode === option}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${billingMode === option ? "bg-indigo-100 text-indigo-700" : "bg-slate-50 text-slate-600 hover:bg-slate-100"}`}
          >
            {t(option === "free" ? "tool.billingFree" : option === "credits" ? "tool.billingCredits" : "tool.billingPass")}
          </button>
        ))}
      </fieldset>
      {billingMode !== "free" ? (
        <PaymentMethodChoice
          value={billingMode === "pass" ? "pass" : "credits"}
          onChange={(method) => handleBillingModeChange(method)}
          currency={currency}
          hideTryOnce
        />
      ) : null}
      {locale !== "en" ? notice : null}
      {siteKey && !verificationUnavailable ? <TurnstileWidget siteKey={siteKey} action={TURNSTILE_POST_VIEWER_ACTION} readyMessage={t("tool.readyMessage")} onTokenChange={setToken} onUnavailable={() => setVerificationUnavailable(true)} /> : null}
      {verificationUnavailable ? <p role="alert" className="mt-4 text-center text-sm text-amber-700">{t("tool.verificationUnavailable")}</p> : null}
      {entitlementMissing && billingMode !== "free" ? <EntitlementNotice notice={entitlementT("notice")} pricingLink={entitlementT("pricingLink")} /> : null}

      {result && !result.ok && result.error.code === "AUTH_REQUIRED" ? (
        <div role="alert" className="mx-auto mt-6 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">{t("tool.errorTitle")}</p>
          <p className="mt-1">{result.error.message}</p>
          <a href={result.error.actionUrl ?? signInHref} className="mt-2 inline-block font-semibold text-indigo-700">{t("tool.signIn")}</a>
        </div>
      ) : null}

      {result && !result.ok && (result.error.code === "FREE_VIEWER_DAILY_LIMIT_REACHED" || result.error.code === "FREE_VIEWER_BUDGET_REACHED") ? (
        <div role="alert" className="mx-auto mt-6 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">{t("tool.errorTitle")}</p>
          <p className="mt-1">{result.error.message}</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <QuotaUpgradeLink tool="post" code={result.error.code} currency={currency} />
            <button type="button" onClick={() => { handleBillingModeChange("credits"); setResult(null); }} className="font-semibold text-indigo-700">{t("tool.useCredits")}</button>
          </div>
        </div>
      ) : null}

      {result && !result.ok && result.error.code !== "AUTH_REQUIRED" && result.error.code !== "FREE_VIEWER_DAILY_LIMIT_REACHED" && result.error.code !== "FREE_VIEWER_BUDGET_REACHED" ? (
        <div role="alert" className="mx-auto mt-6 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">{t("tool.errorTitle")}</p>
          <p className="mt-1">{result.error.message}</p>
          {isLookupQuotaWall(result.error.code) ? (
            <div className="mt-2"><QuotaUpgradeLink tool="post" code={result.error.code} currency={currency} /></div>
          ) : result.error.pricingUrl ? <a href={result.error.pricingUrl} className="mt-2 inline-block font-semibold text-indigo-700">{t("tool.errorPricingLink")}</a> : null}
        </div>
      ) : null}

      {result?.ok ? <Result post={result.post} t={t} locale={locale} /> : null}
      {feedbackRequestId && result ? <LookupFeedback key={feedbackRequestId} lookupId={feedbackRequestId} /> : null}
    </div>
  );
}
