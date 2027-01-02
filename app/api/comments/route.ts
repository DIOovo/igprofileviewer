import { PAID_VIEWER_CREDIT_COST } from "@/lib/entitlements/viewer-costs";
import { createHmac, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import {
  COMMENTS_OPERATION_TTL_SECONDS,
  commentsOperationCacheKey,
  createCommentsCacheFromEnv,
} from "@/lib/comments/cache";
import {
  COMMENTS_MAX_PAGES,
  createCommentsPageToken,
  readCommentsPageToken,
} from "@/lib/comments/pagination";
import { getCommentsPageWithCache } from "@/lib/comments/service";
import { fetchSocialCrawlComments } from "@/lib/comments/socialcrawl";
import { resolveAuthenticatedBillingIdentity } from "@/lib/entitlements/identity";
import { paidCreditLimit } from "@/lib/entitlements/plans";
import { createEntitlementStoreFromEnv } from "@/lib/entitlements/store";
import type {
  CommentFreeAttemptReservation,
  Reservation,
} from "@/lib/entitlements/types";
import { normalizeInstagramPostUrl } from "@/lib/post/url";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { TURNSTILE_COMMENT_VIEWER_ACTION } from "@/lib/security/turnstile-shared";
import type {
  CommentSort,
  CommentBillingMode,
  CommentsLookupErrorCode,
  CommentsLookupResponse,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 20_000;
const PAGE_CREDITS = PAID_VIEWER_CREDIT_COST.comment;
const FREE_PROVIDER_CALLS_PER_UTC_DAY = 100;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const STATUS: Record<CommentsLookupErrorCode, number> = {
  INVALID_POST_URL: 400,
  INVALID_SORT: 400,
  INVALID_PAGE_STATE: 400,
  PRIVATE_OR_UNAVAILABLE: 403,
  DELETED: 404,
  NOT_FOUND: 404,
  BOT_VERIFICATION_REQUIRED: 403,
  BOT_VERIFICATION_UNAVAILABLE: 503,
  FREE_COMMENT_DAILY_LIMIT_REACHED: 429,
  FREE_COMMENT_BUDGET_REACHED: 503,
  MONTHLY_CREDIT_LIMIT_REACHED: 402,
  AUTH_REQUIRED: 401,
  UPSTREAM_TIMEOUT: 504,
  UPSTREAM_ERROR: 502,
  UPSTREAM_UNAVAILABLE: 503,
  INSUFFICIENT_CREDITS: 503,
  CONFIGURATION_ERROR: 503,
  RATE_LIMITED: 429,
  NETWORK_ERROR: 502,
  INTERNAL: 500,
};

function error(
  code: CommentsLookupErrorCode,
  message: string,
  actionUrl?: string,
): CommentsLookupResponse {
  return { ok: false, error: { code, message, ...(actionUrl ? { actionUrl } : {}) } };
}

function respond(payload: CommentsLookupResponse, requestId: string, status?: number) {
  return NextResponse.json(payload, {
    status: status ?? (payload.ok ? 200 : STATUS[payload.error.code]),
    headers: { ...NO_STORE_HEADERS, "X-Request-Id": requestId },
  });
}

function requestIp(request: Request) {
  return request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")
    || "unknown";
}

function hash(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest("hex");
}

function normalizeSort(value: unknown): CommentSort | null {
  return value === "top" || value === "recent" ? value : null;
}

function normalizeBillingMode(value: unknown): CommentBillingMode | null {
  if (value === undefined) return "credits";
  return value === "free" || value === "credits" ? value : null;
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return respond(error("INVALID_PAGE_STATE", "This comment request is too large."), randomUUID());
  }

  const body = await request.json().catch(() => null) as {
    input?: unknown;
    sort?: unknown;
    billingMode?: unknown;
    pageToken?: unknown;
    operationId?: unknown;
    turnstileToken?: unknown;
  } | null;

  const secret = process.env.ENTITLEMENT_HASH_SECRET?.trim()
    || process.env.TURNSTILE_SECRET_KEY?.trim();
  const cache = createCommentsCacheFromEnv();
  const store = createEntitlementStoreFromEnv();
  if (
    !secret
    || !cache
    || !store
    || !process.env.SOCIALCRAWL_API_KEY?.trim()
    || !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
    || !process.env.TURNSTILE_SECRET_KEY?.trim()
  ) {
    return respond(error("CONFIGURATION_ERROR", "Comment lookup is not configured."), randomUUID());
  }

  const pageState = body?.pageToken
    ? readCommentsPageToken(body.pageToken, secret)
    : null;
  if (body?.pageToken && !pageState) {
    return respond(
      error("INVALID_PAGE_STATE", "This comment session expired. Start a new lookup."),
      randomUUID(),
    );
  }

  const normalized = pageState ? normalizeInstagramPostUrl(pageState.postUrl) : normalizeInstagramPostUrl(body?.input);
  if (!normalized) {
    return respond(error("INVALID_POST_URL", "Enter a valid Instagram post or Reel URL."), randomUUID());
  }
  const sort = pageState?.sort ?? normalizeSort(body?.sort);
  if (!sort) return respond(error("INVALID_SORT", "Choose Top or Recent comments."), randomUUID());
  const billingMode = pageState ? "credits" : normalizeBillingMode(body?.billingMode);
  if (!billingMode) {
    return respond(error("INVALID_PAGE_STATE", "Choose the daily free preview or 5 Credits."), randomUUID());
  }

  const initialOperationId = typeof body?.operationId === "string" && UUID_V4.test(body.operationId)
    ? body.operationId
    : null;
  const operationId = pageState?.operationId ?? initialOperationId;
  if (!operationId) {
    return respond(error("INVALID_PAGE_STATE", "This comment request is invalid."), randomUUID());
  }
  const requestId = operationId;

  const ip = requestIp(request);
  const identityHash = hash(ip, secret);
  try {
    const identity = await resolveAuthenticatedBillingIdentity();
    if (!identity) {
      return respond(
        error("AUTH_REQUIRED", "Sign in to use Credits for Comment Viewer.", "/auth/sign-in?returnTo=/comment-viewer"),
        requestId,
      );
    }
    if (pageState && pageState.accountId !== identity.accountId) {
      return respond(error("INVALID_PAGE_STATE", "This comment session belongs to another account."), requestId);
    }
    const operationCacheKey = commentsOperationCacheKey(identity.accountId, operationId);
    const replay = await cache.getOperationResponse(operationCacheKey);
    if (replay) return respond(replay, requestId);

    const verification = await verifyTurnstileToken(
      body?.turnstileToken,
      process.env.TURNSTILE_SECRET_KEY,
      { expectedAction: TURNSTILE_COMMENT_VIEWER_ACTION, remoteIp: ip },
    );
    if (!verification.ok) {
      return respond(verification as CommentsLookupResponse, requestId, verification.status);
    }

    const tokenHash = hash(String(body?.turnstileToken).trim(), secret);
    if (!(await store.claimTurnstileToken(tokenHash))) {
      return respond(
        error("BOT_VERIFICATION_REQUIRED", "Please complete the verification and try again."),
        requestId,
      );
    }
    if ((await store.incrementBaseRate(identityHash)) > 60) {
      return respond(error("RATE_LIMITED", "Too many requests."), requestId);
    }

    const targetHash = hash(`${normalized.shortcode}:${sort}:${pageState?.cursor ?? "first"}`, secret);
    let reservation: Reservation | null = null;
    let freeAttempt: CommentFreeAttemptReservation | null = null;
    if (billingMode === "free") {
      const claimed = await store.claimCommentFreeAttempt(
        identity.accountId,
        identityHash,
        operationId,
      );
      if (!claimed.ok) {
        return respond(
          error(
            "FREE_COMMENT_DAILY_LIMIT_REACHED",
            claimed.reason === "in_progress"
              ? "A free comment lookup is already in progress."
              : "Your daily free comment lookup has already been used. Choose 5 Credits to continue.",
          ),
          requestId,
        );
      }
      freeAttempt = claimed.reservation;
    } else {
      const reserved = await store.reserve(identity, operationId, PAGE_CREDITS);
      if (!reserved.ok) {
        await store.recordUsage({
          requestId,
          accountId: identity.accountId,
          anonymousIdentityHash: null,
          usernameHash: targetHash,
          credits: 0,
          operation: "post_comments_lookup",
          cacheHit: false,
          plan: identity.plan,
          allocations: [],
          providerCallPerformed: false,
          providerCreditsUsed: 0,
          outcome: "limit_reached",
        });
        const message = identity.plan === "free"
          ? "You need 5 Credits to load this comment page."
          : `You've used your available ${paidCreditLimit(identity.plan).toLocaleString("en-US")} monthly Credits.`;
        return respond(error("MONTHLY_CREDIT_LIMIT_REACHED", message, "/pricing"), requestId);
      }
      reservation = reserved.reservation;
    }

    let providerCalled = false;
    const lookup = await getCommentsPageWithCache(
      normalized.shortcode,
      sort,
      pageState?.cursor ?? null,
      {
        cache,
        fetchPage: async () => {
          if (freeAttempt && !(await store.claimCommentFreeProviderCall(FREE_PROVIDER_CALLS_PER_UTC_DAY))) {
            return {
              ok: false as const,
              error: {
                code: "FREE_COMMENT_BUDGET_REACHED" as const,
                message: "Today's free comment budget is used. Choose 5 Credits to continue.",
              },
              providerCreditsUsed: 0,
            };
          }
          providerCalled = true;
          return fetchSocialCrawlComments(
            normalized.url,
            sort,
            pageState?.cursor ?? null,
            requestId,
          );
        },
      },
    ).catch(async (cause) => {
      if (reservation) await store.release(reservation);
      if (freeAttempt && !providerCalled) {
        await store.releaseCommentFreeAttempt(freeAttempt).catch(() => undefined);
      }
      throw cause;
    });

    if (!lookup.ok) {
      if (reservation) await store.release(reservation);
      if (freeAttempt && lookup.error.code === "FREE_COMMENT_BUDGET_REACHED") {
        await store.releaseCommentFreeAttempt(freeAttempt);
      }
      await store.recordUsage({
        requestId,
        accountId: identity.accountId,
        anonymousIdentityHash: null,
        usernameHash: targetHash,
        credits: 0,
        operation: "post_comments_lookup",
        cacheHit: false,
        plan: identity.plan,
        allocations: reservation?.allocations ?? [],
        providerCallPerformed: providerCalled,
        providerCreditsUsed: lookup.providerCreditsUsed,
        outcome: lookup.error.code === "FREE_COMMENT_BUDGET_REACHED"
          ? "limit_reached"
          : "provider_error",
      });
      const failure: CommentsLookupResponse = { ok: false, error: lookup.error };
      await cache.setOperationResponse(operationCacheKey, failure, COMMENTS_OPERATION_TTL_SECONDS);
      return respond(failure, requestId);
    }

    const seen = new Set(pageState?.seenCommentIds ?? []);
    const comments = lookup.page.comments.filter((comment) => !seen.has(comment.id));
    const validPage = comments.length > 0;
    if (reservation) {
      if (validPage) await store.commit(reservation);
      else await store.release(reservation);
    }

    const page = pageState?.page ?? 1;
    const seenCommentIds = [...seen, ...comments.map((comment) => comment.id)].slice(-45);
    const canLoadMore = Boolean(
      lookup.page.hasMore
      && lookup.page.nextCursor
      && page < COMMENTS_MAX_PAGES,
    );
    const nextPageToken = canLoadMore
      ? createCommentsPageToken({
          accountId: identity.accountId,
          postUrl: normalized.url,
          shortcode: normalized.shortcode,
          sort,
          cursor: lookup.page.nextCursor!,
          page: page + 1,
          operationId: randomUUID(),
          seenCommentIds,
        }, secret)
      : null;

    await store.recordUsage({
      requestId,
      accountId: identity.accountId,
      anonymousIdentityHash: null,
      usernameHash: targetHash,
      credits: reservation && validPage ? PAGE_CREDITS : 0,
      operation: "post_comments_lookup",
      cacheHit: lookup.cacheHit,
      plan: identity.plan,
      allocations: reservation?.allocations ?? [],
      providerCallPerformed: providerCalled,
      providerCreditsUsed: lookup.providerCreditsUsed,
      outcome: "success",
    });

    const success: CommentsLookupResponse = {
      ok: true,
      postUrl: normalized.url,
      sort,
      comments,
      total: lookup.page.total,
      page,
      hasMore: canLoadMore,
      nextPageToken,
    };
    await cache.setOperationResponse(operationCacheKey, success, COMMENTS_OPERATION_TTL_SECONDS);
    return respond(success, requestId);
  } catch (cause) {
    console.error("Comments API internal error", { requestId, cause });
    return respond(error("INTERNAL", "Comment lookup failed."), requestId);
  }
}
