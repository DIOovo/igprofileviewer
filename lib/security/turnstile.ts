import "server-only";

import type { ProfileError } from "../types";

const SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const MAX_TOKEN_LENGTH = 2_048;
const DEFAULT_TIMEOUT_MS = 8_000;

type VerificationResult =
  | { ok: true }
  | { ok: false; error: ProfileError; status: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function failure(
  code:
    | "BOT_VERIFICATION_REQUIRED"
    | "BOT_VERIFICATION_UNAVAILABLE"
    | "CONFIGURATION_ERROR",
  status: number,
): VerificationResult {
  return {
    ok: false,
    status,
    error: {
      code,
      message:
        code === "BOT_VERIFICATION_REQUIRED"
          ? "Please complete the verification and try again."
          : code === "BOT_VERIFICATION_UNAVAILABLE"
            ? "Verification is temporarily unavailable. Please try again shortly."
            : "Profile lookup is not configured.",
    },
  };
}

export async function verifyTurnstileToken(
  rawToken: unknown,
  secretKey: string | undefined,
  options: {
    expectedAction: string;
    remoteIp?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  },
): Promise<VerificationResult> {
  if (typeof rawToken !== "string" || !rawToken.trim()) {
    return failure("BOT_VERIFICATION_REQUIRED", 400);
  }

  const token = rawToken.trim();
  if (token.length > MAX_TOKEN_LENGTH) {
    return failure("BOT_VERIFICATION_REQUIRED", 403);
  }
  if (!secretKey?.trim()) return failure("CONFIGURATION_ERROR", 503);

  const body = new URLSearchParams({ secret: secretKey, response: token });
  if (options.remoteIp && options.remoteIp !== "unknown") {
    body.set("remoteip", options.remoteIp);
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );

  try {
    const response = await (options.fetchImpl ?? fetch)(SITEVERIFY_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
      cache: "no-store",
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);

    if (!response.ok || !isRecord(payload)) {
      return failure("BOT_VERIFICATION_UNAVAILABLE", 503);
    }
    if (payload.success !== true || payload.action !== options.expectedAction) {
      return failure("BOT_VERIFICATION_REQUIRED", 403);
    }
    return { ok: true };
  } catch {
    return failure("BOT_VERIFICATION_UNAVAILABLE", 503);
  } finally {
    clearTimeout(timeout);
  }
}
