"use client";

import QuotaUpgradeLink from "./QuotaUpgradeLink";
import { isLookupQuotaWall } from "@/lib/analytics/lookup-quota";
import { trackLookupResult, trackPvuv } from "@/lib/pvuv/client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { BadgeCheck, CircleUserRound, Heart, MessageCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import type { Currency } from "@/lib/currency";
import { localizedPath } from "@/lib/auth/paths";
import { COMMENT_EXPORT_PATH, commentExportRows, commentsToCsv } from "@/lib/comments/export";
import { normalizeInstagramPostUrl } from "@/lib/post/url";
import { TURNSTILE_COMMENT_VIEWER_ACTION } from "@/lib/security/turnstile-shared";
import type {
  CommentSort,
  CommentBillingMode,
  CommentsLookupResponse,
  InstagramPostComment,
} from "@/lib/types";
import MediaImage from "./MediaImage";
import TurnstileWidget from "./TurnstileWidget";

const POST_URL = /^https:\/\/(?:www\.)?instagram\.com\/(?:p|reel|tv)\/[A-Za-z0-9_-]+\/?(?:\?.*)?$/;

function newOperationId() {
  return crypto.randomUUID();
}

function CommentCard({ comment, locale }: { comment: InstagramPostComment; locale: string }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm">
      <div className="flex items-start gap-3">
        <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-slate-100 text-slate-400">
          {comment.author.avatarUrl ? (
            <MediaImage
              src={comment.author.avatarUrl}
              alt=""
              fill
              sizes="40px"
              className="object-cover"
            />
          ) : (
            <CircleUserRound className="m-2 h-6 w-6" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="truncate font-semibold text-slate-900">@{comment.author.username}</p>
            {comment.author.verified ? <BadgeCheck className="h-4 w-4 text-indigo-600" aria-label="Verified" /> : null}
            {comment.publishedAt ? (
              <time className="text-xs text-slate-500" dateTime={comment.publishedAt}>
                {new Date(comment.publishedAt).toLocaleString(locale, {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            ) : null}
          </div>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{comment.text}</p>
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
            {comment.likeCount !== null ? (
              <span className="inline-flex items-center gap-1.5"><Heart className="h-3.5 w-3.5" aria-hidden="true" />{comment.likeCount.toLocaleString(locale)}</span>
            ) : null}
            {comment.replyCount !== null ? (
              <span className="inline-flex items-center gap-1.5"><MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />{comment.replyCount.toLocaleString(locale)}</span>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}

type ExportFormat = "csv" | "xlsx";

type LoadedComments = {
  postUrl: string;
  sort: CommentSort;
  comments: InstagramPostComment[];
  total: number | null;
  page: number;
  nextPageToken: string | null;
};

// Pass an already-loaded result through same-tab navigation without another lookup.
let exportHandoff: LoadedComments | undefined;

export default function CommentViewerTool({
  currency = "USD",
  exportMode = false,
  initialPostUrl = "",
}: {
  currency?: Currency;
  exportMode?: boolean;
  initialPostUrl?: string;
} = {}) {
  const t = useTranslations("commentViewer");
  const locale = useLocale();
  const [input, setInput] = useState(initialPostUrl);
  const [sort, setSort] = useState<CommentSort>("top");
  const [billingMode, setBillingMode] = useState<CommentBillingMode>("free");
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [verificationUnavailable, setVerificationUnavailable] = useState(false);
  const [widgetGeneration, setWidgetGeneration] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [result, setResult] = useState<CommentsLookupResponse | null>(null);
  const [comments, setComments] = useState<InstagramPostComment[]>([]);
  const [postUrl, setPostUrl] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [loadedSort, setLoadedSort] = useState<CommentSort>("top");
  const [downloadFormat, setDownloadFormat] = useState<ExportFormat | null>(null);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const operationIdRef = useRef<string | null>(null);
  const operationTargetRef = useRef<string | null>(null);

  useEffect(() => {
    if (!exportMode || !exportHandoff || exportHandoff.postUrl !== initialPostUrl) return;
    const data = exportHandoff;
    exportHandoff = undefined;
    setComments(data.comments);
    setPostUrl(data.postUrl);
    setSort(data.sort);
    setLoadedSort(data.sort);
    setTotal(data.total);
    setPage(data.page);
    setNextPageToken(data.nextPageToken);
  }, [exportMode, initialPostUrl]);

  useEffect(() => {
    fetch("/api/turnstile/config", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("verification unavailable");
        return response.json() as Promise<{ siteKey?: string }>;
      })
      .then((data) => setSiteKey(data.siteKey ?? null))
      .catch(() => setVerificationUnavailable(true));
  }, []);

  function resetVerification() {
    setToken(null);
    setWidgetGeneration((value) => value + 1);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    trackPvuv("lookup_submit", { tool: "comment" });
    const target = `${input.trim()}:${sort}:${billingMode}`;
    setResult(null);
    if (!POST_URL.test(input.trim())) {
      setResult({ ok: false, error: { code: "INVALID_POST_URL", message: t("tool.invalidUrl") } });
      return;
    }
    if (!token) {
      setResult({ ok: false, error: { code: "BOT_VERIFICATION_REQUIRED", message: t("tool.verifyFirst") } });
      return;
    }
    if (!operationIdRef.current || operationTargetRef.current !== target) {
      operationIdRef.current = newOperationId();
      operationTargetRef.current = target;
    }

    setLoading(true);
    setDownloadFailed(false);
    setComments([]);
    setPostUrl(null);
    setTotal(null);
    setPage(0);
    setNextPageToken(null);
    try {
      trackPvuv("lookup_started", { tool: "comment" });
      const response = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input,
          sort,
          billingMode,
          operationId: operationIdRef.current,
          turnstileToken: token,
        }),
      });
      const next = await response.json() as CommentsLookupResponse;
      setResult(next);
      trackLookupResult("comment", next);
      operationIdRef.current = null;
      operationTargetRef.current = null;
      if (next.ok) {
        setComments(next.comments);
        setPostUrl(next.postUrl);
        setLoadedSort(next.sort);
        setTotal(next.total);
        setPage(next.page);
        setNextPageToken(next.nextPageToken);
      }
    } catch {
      trackPvuv("lookup_failed", { tool: "comment", error_code: "NETWORK_ERROR" });
      setResult({ ok: false, error: { code: "NETWORK_ERROR", message: t("tool.networkError") } });
    } finally {
      setLoading(false);
      resetVerification();
    }
  }

  async function loadMore() {
    if (!nextPageToken || !token || loadingMore) return;
    setLoadingMore(true);
    setResult(null);
    try {
      trackPvuv("lookup_started", { tool: "comment" });
      const response = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageToken: nextPageToken, turnstileToken: token }),
      });
      const next = await response.json() as CommentsLookupResponse;
      setResult(next);
      trackLookupResult("comment", next);
      if (next.ok) {
        setComments((current) => {
          const ids = new Set(current.map((comment) => comment.id));
          return [...current, ...next.comments.filter((comment) => !ids.has(comment.id))];
        });
        setTotal(next.total ?? total);
        setPage(next.page);
        setNextPageToken(next.nextPageToken);
      } else {
        // A confirmed failed page releases its reservation. Start a fresh lookup
        // rather than silently reusing a finalized operation.
        setNextPageToken(null);
      }
    } catch {
      trackPvuv("lookup_failed", { tool: "comment", error_code: "NETWORK_ERROR" });
      setResult({ ok: false, error: { code: "NETWORK_ERROR", message: t("tool.networkError") } });
    } finally {
      setLoadingMore(false);
      resetVerification();
    }
  }

  async function download(format: ExportFormat) {
    if (!postUrl || comments.length === 0 || downloadFormat) return;
    const shortcode = normalizeInstagramPostUrl(postUrl)?.shortcode ?? "post";
    setDownloadFormat(format);
    setDownloadFailed(false);
    try {
      const file = format === "csv"
        ? new Blob([commentsToCsv(comments)], { type: "text/csv;charset=utf-8" })
        : await (await import("write-excel-file/universal-single-thread")).default(commentExportRows(comments)).toBlob();
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = "instagram-comments-" + shortcode + "." + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      trackPvuv("comment_export_download", { format, rows: comments.length });
    } catch {
      setDownloadFailed(true);
    } finally {
      setDownloadFormat(null);
    }
  }

  const publicPost = exportMode ? normalizeInstagramPostUrl(input)?.url : undefined;
  const exportReturnPath = publicPost ? COMMENT_EXPORT_PATH + "?post=" + encodeURIComponent(publicPost) : COMMENT_EXPORT_PATH;
  const returnPath = exportMode ? exportReturnPath : localizedPath(locale, "/comment-viewer");
  const signInHref = `${localizedPath(locale, "/auth/sign-in")}?returnTo=${encodeURIComponent(returnPath)}`;
  const errorMessage = result && !result.ok
    ? result.error.code === "FREE_COMMENT_DAILY_LIMIT_REACHED"
      ? t("tool.freeUsed")
      : result.error.code === "FREE_COMMENT_BUDGET_REACHED"
        ? t("tool.freeBudgetUsed")
        : result.error.message
    : null;

  return (
    <div id="comment-search" className="mx-auto max-w-3xl scroll-mt-24">
      <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-lg shadow-slate-200/60">
        <div className="sm:flex sm:gap-3">
          <label htmlFor="comment-post-url" className="sr-only">{t("tool.label")}</label>
          <input
            id="comment-post-url"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            type="url"
            inputMode="url"
            placeholder={t("tool.placeholder")}
            className="h-12 w-full rounded-xl border-0 bg-slate-50 px-4 text-base text-slate-900 outline-none ring-indigo-500 placeholder:text-slate-400 focus:ring-2"
          />
          <button type="submit" data-plausible-click="comment_lookup_submit" data-plausible-section="comment_tool" disabled={loading || !siteKey || !token || verificationUnavailable} className="mt-3 h-12 w-full rounded-xl bg-indigo-600 px-6 font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:mt-0 sm:w-auto sm:min-w-40">
            {loading ? t("tool.buttonLoading") : t("tool.buttonReady")}
          </button>
        </div>
        <fieldset className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <legend className="sr-only">{t("tool.sortLabel")}</legend>
          <span aria-hidden="true" className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("tool.sortLabel")}</span>
          {(["top", "recent"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setSort(option)}
              data-plausible-click={`comment_sort_${option}`}
              data-plausible-section="comment_tool"
              aria-pressed={sort === option}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${sort === option ? "bg-indigo-100 text-indigo-700" : "bg-slate-50 text-slate-600 hover:bg-slate-100"}`}
            >
              {t(`tool.sort${option === "top" ? "Top" : "Recent"}`)}
            </button>
          ))}
        </fieldset>
        <p className="mt-2 text-xs text-slate-500">{t("tool.sortNote")}</p>
        <fieldset className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <legend className="sr-only">{t("tool.billingLabel")}</legend>
          <span aria-hidden="true" className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{t("tool.billingLabel")}</span>
          {(["free", "credits"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setBillingMode(option)}
              data-plausible-click={`comment_billing_${option}`}
              data-plausible-section="comment_tool"
              aria-pressed={billingMode === option}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${billingMode === option ? "bg-indigo-100 text-indigo-700" : "bg-slate-50 text-slate-600 hover:bg-slate-100"}`}
            >
              {t(option === "free" ? "tool.billingFree" : "tool.billingCredits")}
            </button>
          ))}
        </fieldset>
      </form>

      <p className="mt-3 text-center text-sm text-slate-500">{t("tool.creditNotice")}</p>
      {siteKey && !verificationUnavailable ? (
        <TurnstileWidget
          key={widgetGeneration}
          siteKey={siteKey}
          action={TURNSTILE_COMMENT_VIEWER_ACTION}
          subject="comments"
          readyMessage={t("tool.readyMessage")}
          onTokenChange={setToken}
          onUnavailable={() => setVerificationUnavailable(true)}
        />
      ) : null}
      {verificationUnavailable ? <p role="alert" className="mt-4 text-center text-sm text-amber-700">{t("tool.verificationUnavailable")}</p> : null}

      {result && !result.ok ? (
        <div role="alert" className="mx-auto mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">{t("tool.errorTitle")}</p>
          <p className="mt-1">{errorMessage}</p>
          {result.error.code === "FREE_COMMENT_DAILY_LIMIT_REACHED" || result.error.code === "FREE_COMMENT_BUDGET_REACHED" ? (
            <button
              type="button"
              onClick={() => {
                setBillingMode("credits");
                setResult(null);
              }}
              className="mt-2 inline-flex font-semibold text-indigo-700"
            >
              {t("tool.useCredits")}
            </button>
          ) : null}
          {result.error.code === "AUTH_REQUIRED" ? <a href={signInHref} className="mt-2 inline-flex font-semibold text-indigo-700">{t("tool.signIn")}</a> : null}
          {isLookupQuotaWall(result.error.code) ? (
            <div className="mt-2"><QuotaUpgradeLink tool="comment" code={result.error.code} currency={currency} /></div>
          ) : result.error.actionUrl === "/pricing" ? <a href={localizedPath(locale, "/pricing")} className="mt-2 inline-flex font-semibold text-indigo-700">{t("tool.pricing")}</a> : null}
        </div>
      ) : null}

      {postUrl ? (
        <section className="mt-8" aria-live="polite">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm text-slate-500">{t("tool.resultsFor")}</p>
              <a href={postUrl} target="_blank" rel="noopener noreferrer" className="mt-1 block truncate font-semibold text-indigo-700 hover:text-indigo-800">{postUrl}</a>
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <dl className="flex shrink-0 gap-5 text-sm">
                <div><dt className="text-slate-500">{t("tool.loaded")}</dt><dd className="font-semibold text-slate-900">{comments.length.toLocaleString(locale)}</dd></div>
                <div><dt className="text-slate-500">{t("tool.total")}</dt><dd className="font-semibold text-slate-900">{total?.toLocaleString(locale) ?? t("tool.notAvailable")}</dd></div>
              </dl>
              {!exportMode && locale === "en" && comments.length > 0 ? (
                <Link
                  href={{ pathname: COMMENT_EXPORT_PATH, query: { post: postUrl } }}
                  onNavigate={() => {
                    exportHandoff = { postUrl, sort: loadedSort, comments, total, page, nextPageToken };
                  }}
                  className="rounded-lg border border-indigo-200 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
                >
                  Export
                </Link>
              ) : null}
            </div>
          </div>

          {exportMode && comments.length > 0 ? (
            <div className="mt-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-left">
              <div className="flex flex-wrap gap-2">
                {(["csv", "xlsx"] as const).map((format) => (
                  <button
                    key={format}
                    type="button"
                    disabled={downloadFormat !== null}
                    onClick={() => { void download(format); }}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-400"
                  >
                    {downloadFormat === format ? "Preparing…" : format === "csv" ? "Download CSV" : "Download Excel"}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-600">Downloads include the {comments.length.toLocaleString(locale)} comments in these results. No extra Credits for the file.</p>
              {downloadFailed ? <p role="alert" className="mt-2 text-sm text-amber-800">The file could not be downloaded. Try again.</p> : null}
            </div>
          ) : null}

          {comments.length > 0 ? (
            <div className="mt-4 space-y-3">
              {comments.map((comment) => <CommentCard key={comment.id} comment={comment} locale={locale} />)}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">{t("tool.empty")}</div>
          )}

          {nextPageToken ? (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={loadMore}
                data-plausible-click="comment_load_more"
                data-plausible-section="comment_results"
                disabled={loadingMore || !token}
                className="rounded-xl bg-indigo-600 px-6 py-3 font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {loadingMore ? t("tool.loadingMore") : t("tool.loadMore")}
              </button>
              <p className="mt-2 text-xs text-slate-500">{t("tool.pageStatus", { page, max: 3 })}</p>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
