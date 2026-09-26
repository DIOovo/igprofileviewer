import { createNeonAuth } from "@neondatabase/auth/next/server";
import { NextRequest, NextResponse } from "next/server";
import { getNeonAuthConfig } from "@/lib/auth/config";

/**
 * Builds the Neon Auth middleware used to complete the Magic Link flow.
 *
 * The Magic Link email points back at /auth/complete with a
 * `neon_auth_session_verifier` query param. At that point no session cookie
 * exists yet, so the route handler's getCurrentUser() sees nothing and no
 * app_users row is written. This middleware — mounted only on /auth/complete —
 * lets Neon's SDK exchange the verifier for a real session cookie before the
 * route runs, after which getCurrentUser() resolves and ensureAppUser() maps
 * the user into public.app_users.
 *
 * The config MUST come from the shared getNeonAuthConfig() (same baseUrl,
 * cookie secret, sameSite, sessionDataTtl) — a divergent middleware config was
 * the root cause of the verifier exchange failing and bouncing the user to
 * /auth/sign-in with a null session.
 *
 * Returns null when auth is not configured so the site keeps serving anonymous
 * Free users (homepage, pricing, profile API) without any login enforcement.
 */
export function buildAuthMiddleware() {
  const config = getNeonAuthConfig();
  if (!config) return null;
  return createNeonAuth(config).middleware({ loginUrl: "/auth/sign-in" });
}

const auth = buildAuthMiddleware();

export default function middleware(request: NextRequest) {
  if (!auth) return NextResponse.next();
  return auth(request);
}

/**
 * Only the Magic Link completion endpoint is matched. Query strings (such as
 * `?neon_auth_session_verifier=...`) are ignored by the matcher, which applies
 * to the pathname only. No public route is protected, so anonymous Free users
 * continue to reach the homepage, pricing, and the profile API.
 */
export const config = {
  matcher: ["/auth/complete"],
};