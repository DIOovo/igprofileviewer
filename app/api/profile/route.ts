import { randomUUID } from "node:crypto";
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

const STATUS_BY_CODE: Record<ProfileErrorCode, number> = {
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
  const username = normalizeInstagramUsername(input);
  if (!username) {
    return respond(error("INVALID_USERNAME", "Enter a valid username."), requestId);
  }

  const mockEnabled =
    process.env.NODE_ENV !== "production" && process.env.ENABLE_MOCK === "1";
  if (mockEnabled) return respond(getMockProfile(username), requestId);

  const cache = createProfileCacheFromEnv();
  if (!cache || !process.env.SOCIALCRAWL_API_KEY) {
    console.error("Profile API configuration error", { requestId });
    return respond(
      error("CONFIGURATION_ERROR", "Profile lookup is not configured."),
      requestId,
    );
  }

  try {
    const requestCount = await cache.increment(
      `profile-rate:all:${requestIp(request)}:${minuteStamp(new Date())}`,
      120,
    );
    if (requestCount > 60) {
      return respond(error("RATE_LIMITED", "Too many requests."), requestId);
    }

    const verification = await verifyTurnstileToken(
      turnstileToken,
      process.env.TURNSTILE_SECRET_KEY,
      {
        expectedAction: TURNSTILE_PROFILE_VIEWER_ACTION,
        remoteIp: requestIp(request),
      },
    );
    if (!verification.ok) {
      console.warn("Profile verification rejected", {
        requestId,
        code: verification.error.code,
      });
      return respond(verification, requestId, verification.status);
    }

    const result = await getProfileWithCache(username, {
      cache,
      fetchProfile: fetchSocialCrawlProfile,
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
