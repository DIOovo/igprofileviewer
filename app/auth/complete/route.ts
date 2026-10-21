import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { createDatabaseFromEnv } from "@/lib/db";
import { ensureAppUser, grantLoginWelcomePass } from "@/lib/db/entitlements";
import { normalizeAuthReturnTo } from "@/lib/auth/paths";

export const dynamic = "force-dynamic";

/**
 * Landing target after a successful Neon Auth sign-in. Syncs the Neon Auth
 * user into public.app_users (keyed by auth_provider_user_id, never by email)
 * so the account mapping exists even before the first profile lookup.
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const returnTo = normalizeAuthReturnTo(requestUrl.searchParams.get("returnTo"));
  const destination = new URL(returnTo, request.url);
  if (process.env.NODE_ENV === "development") {
    // Diagnostic only: booleans, never token/verifier/cookie values.
    const cookieHeader = request.headers.get("cookie") ?? "";
    console.log("[auth/complete]", {
      hasVerifier: requestUrl.searchParams.has("neon_auth_session_verifier"),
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
      if (db) {
        const accountId = await ensureAppUser(db, user);
        await grantLoginWelcomePass(db, accountId);
      }
    }
  } catch (cause) {
    console.error("Auth complete: app user sync failed", { cause });
  }
  return NextResponse.redirect(destination, { status: 303 });
}
