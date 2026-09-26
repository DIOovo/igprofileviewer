import "server-only";

import type { NeonAuthConfig } from "@neondatabase/auth/server";

/**
 * Single source of truth for the server-side Neon Auth configuration.
 *
 * Both the route-handler auth instance (lib/auth/server.ts) and the middleware
 * (middleware.ts) MUST be built from this identical config so that cookies set
 * by the API proxy during Magic Link sign-in (sameSite / sessionDataTtl /
 * cookie secret) match what the middleware expects when exchanging the
 * `neon_auth_session_verifier`. Divergent configs are the root cause of the
 * "redirected back to /auth/sign-in, session null" bug.
 */
export function getNeonAuthConfig(): NeonAuthConfig | null {
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim();
  const cookieSecret = process.env.NEON_AUTH_COOKIE_SECRET?.trim();
  if (!baseUrl || !cookieSecret) return null;
  return {
    baseUrl,
    cookies: { secret: cookieSecret, sessionDataTtl: 300, sameSite: "lax" },
    // Only enable verbose SDK logs in development so we can trace the Magic
    // Link verifier exchange. Never logs token/cookie values — the SDK logger
    // emits metadata (component, proxyPath, status, host) only.
    ...(process.env.NODE_ENV === "development" ? { logLevel: "debug" as const } : {}),
  };
}