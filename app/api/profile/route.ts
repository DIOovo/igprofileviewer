import { createHmac, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { ProfileErrorCode, ProfileResponse } from "@/lib/types";
import { getMockProfile } from "@/lib/mock";
import { createProfileCacheFromEnv } from "@/lib/profile/cache";
import { getProfileWithCache } from "@/lib/profile/service";
import { fetchSocialCrawlProfile } from "@/lib/profile/socialcrawl";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { TURNSTILE_PROFILE_VIEWER_ACTION } from "@/lib/security/turnstile-shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 4_096;
const FIRST_PASS_TTL_MS = 24 * 60 * 60 * 1_000;
const FALLBACK_WINDOW_SECONDS = 24 * 60 * 60;
const FALLBACK_MAX_REQUESTS = 2;

const STATUS_BY_CODE: Record<ProfileErrorCode, number> = {
  PROFILE_LOOKUP_DISABLED: 503,
  INVALID_USERNAME: 400,
  NOT_FOUND: 404,
  PRIVATE: 403,
  BOT_VERIFICATION_REQUIRED: 403,
  RATE_LIMITED: 429,
  UPSTREAM_ERROR: 502,
  UPSTREAM_UNAVAILABLE: 503,
  UPSTREAM_TIMEOUT: 504,
  INSUFFICIENT_CREDITS: 503,
  CONFIGURATION_ERROR: 503,
  NETWORK: 502,
  NETWORK_ERROR: 502,
  INTERNAL: 500,
};

function respond(
  payload: ProfileResponse,
  requestId: string,
  statusOverride?: number,
) {
  return NextResponse.json(payload, {
    status: statusOverride ?? (payload.ok ? 200 : STATUS_BY_CODE[payload.error.code]),
    headers: { ...NO_STORE_HEADERS, "X-Request-Id": requestId },
  });
}

function requestIp(request: Request): string {
  return (
    request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function minuteStamp(now: Date): string {
  return now.toISOString().slice(0, 16);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function error(code: ProfileErrorCode, message: string): ProfileResponse {
  return { ok: false, error: { code, message } };
}

export async function POST(request: Request) {
  if (process.env.PROFILE_LOOKUP_ENABLED !== "true") {
    return NextResponse.json(
      error("PROFILE_LOOKUP_DISABLED", "Profile lookup is temporarily unavailable."),
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const requestId = randomUUID();
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return respond(error("INVALID_USERNAME", "Enter a valid username."), requestId);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return respond(error("INVALID_USERNAME", "Enter a valid username."), requestId);
  }

  const input = isRecord(body) ? body.input : undefined;
  const turnstileToken = isRecord(body) ? body.turnstileToken : undefined;
  const turnstileUnavailable =
    isRecord(body) && body.turnstileUnavailable === true;
  const username = normalizeInstagramUsername(input);
  if (!username) {
    return respond(error("INVALID_USERNAME", "Enter a valid username."), requestId);
  }

  const mockEnabled =
    process.env.NODE_ENV !== "production" && process.env.ENABLE_MOCK === "1";
  if (mockEnabled) return respond(getMockProfile(username), requestId);

  const cache = createProfileCacheFromEnv();
  if (
    !cache ||
    !process.env.SOCIALCRAWL_API_KEY?.trim() ||
    !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
    !process.env.TURNSTILE_SECRET_KEY?.trim()
  ) {
    console.error("Profile API configuration error", { requestId });
    return respond(
      error("CONFIGURATION_ERROR", "Profile lookup is not configured."),
      requestId,
    );
  }

  try {
    const ip = requestIp(request);
    const clientHash = createHmac(
      "sha256",
      process.env.TURNSTILE_SECRET_KEY!,
    )
      .update(ip)
      .digest("hex");
    const requestCount = await cache.increment(
      `profile-rate:all:${clientHash}:${minuteStamp(new Date())}`,
      120,
    );
    if (requestCount > 60) {
      console.warn("Profile rate limit reached", { requestId, stage: "base" });
      return respond(error("RATE_LIMITED", "Too many requests."), requestId);
    }

    let verificationMode: "first-pass" | "turnstile" | "fallback";
    const firstPass = await cache.acquireLock(
      `profile-first:${clientHash}`,
      "claimed",
      FIRST_PASS_TTL_MS,
    );
    if (firstPass) {
      verificationMode = "first-pass";
    } else if (typeof turnstileToken === "string" && turnstileToken.trim()) {
      const verification = await verifyTurnstileToken(
        turnstileToken,
        process.env.TURNSTILE_SECRET_KEY,
        {
          expectedAction: TURNSTILE_PROFILE_VIEWER_ACTION,
          remoteIp: ip,
        },
      );
      if (!verification.ok) {
        console.warn("Profile verification rejected", {
          requestId,
          code: verification.error.code,
        });
        return respond(verification, requestId, verification.status);
      }
      verificationMode = "turnstile";
    } else if (turnstileUnavailable) {
      const fallbackCount = await cache.increment(
        `profile-turnstile-fallback:${clientHash}`,
        FALLBACK_WINDOW_SECONDS,
      );
      if (fallbackCount > FALLBACK_MAX_REQUESTS) {
        console.warn("Profile rate limit reached", {
          requestId,
          stage: "fallback",
        });
        return respond(error("RATE_LIMITED", "Too many requests."), requestId);
      }
      verificationMode = "fallback";
    } else {
      return respond(
        error("BOT_VERIFICATION_REQUIRED", "Please complete the verification and try again."),
        requestId,
      );
    }
    console.info("Profile verification mode", { requestId, verificationMode });

    const result = await getProfileWithCache(username, {
      cache,
      fetchProfile: (handle, generation, cachedAbout) =>
        fetchSocialCrawlProfile(handle, generation, {}, cachedAbout),
      onCacheEvent: (cacheEvent) => {
        console.info("Profile cache event", { requestId, cacheEvent });
      },
    });
    if (!result.ok) {
      console.warn("Profile lookup failed", {
        requestId,
        code: result.error.code,
      });
    }
    return respond(result, requestId);
  } catch {
    console.error("Profile API internal error", { requestId });
    return respond(error("INTERNAL", "Profile lookup failed."), requestId);
  }
}
