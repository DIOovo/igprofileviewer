import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { createDatabaseFromEnv } from "@/lib/db";
import { ensureAppUser } from "@/lib/db/entitlements";

export const dynamic = "force-dynamic";

/**
 * Landing target after a successful Magic Link sign-in. Syncs the Neon Auth
 * user into public.app_users (keyed by auth_provider_user_id, never by email)
 * so the account mapping exists even before the first profile lookup.
 */
export async function GET(request: Request) {
  const home = new URL("/", request.url);
  if (process.env.NODE_ENV === "development") {
    // Diagnostic only: booleans, never token/verifier/cookie values.
    const url = new URL(request.url);
    const cookieHeader = request.headers.get("cookie") ?? "";
    console.log("[auth/complete]", {
      hasVerifier: url.searchParams.has("neon_auth_session_verifier"),
      hasChallengeCookie: /__Secure-neon-auth\.session_chall?enge=/.test(cookieHeader),
      hasSessionCookie: cookieHeader.includes("__Secure-neon-auth.session_token="),
    });
  }
  try {
    const user = await getCurrentUser();
    if (process.env.NODE_ENV === "development") {
      console.log("[auth/complete] getCurrentUser", { hasUser: Boolean(user) });
    }
    if (user) {
      const db = createDatabaseFromEnv();
      if (db) await ensureAppUser(db, user);
    }
  } catch (cause) {
    console.error("Auth complete: app user sync failed", { cause });
  }
  return NextResponse.redirect(home, { status: 303 });
}
