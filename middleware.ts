import { CHATGPT_COOKIE, CHATGPT_MAX_AGE, createChatgptGrant, isChatgptArrival, isSafariArrival, verifyChatgptGrant } from "@/lib/experiments/chatgpt";
import { createNeonAuth } from "@neondatabase/auth/next/server";
import createIntlMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { getNeonAuthConfig } from "@/lib/auth/config";
import { locales, defaultLocale } from "@/i18n/config";
import { INTERNAL_ANALYTICS_COOKIE } from "@/lib/analytics/internal";

const TAGGED_VIEWER_PATH = "/tagged-viewer";

function buildIntlMiddleware(alternateLinks: boolean) {
  return createIntlMiddleware({
    locales,
    defaultLocale,
    localePrefix: "as-needed",
    localeDetection: false,
    alternateLinks,
  });
}

function buildAuthMiddleware() {
  const config = getNeonAuthConfig();
  if (!config) return null;
  return createNeonAuth(config).middleware({ loginUrl: "/auth/sign-in" });
}

export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/internal" || pathname.startsWith("/internal/")) {
    return NextResponse.next();
  }

  const isAuthRoute = pathname === "/auth/complete"
    || locales.some((locale) => pathname === `/${locale}/auth/complete`);
  if (isAuthRoute) {
    const authMiddleware = buildAuthMiddleware();
    if (authMiddleware) {
      return authMiddleware(request);
    }
  }

  const analyticsMode = request.nextUrl.searchParams.get("internal");
  if ((request.method === "GET" || request.method === "HEAD") && (analyticsMode === "1" || analyticsMode === "0")) {
    const url = request.nextUrl.clone();
    url.searchParams.delete("internal");
    const response = NextResponse.redirect(url);
    response.cookies.set(INTERNAL_ANALYTICS_COOKIE, analyticsMode, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: url.protocol === "https:",
      maxAge: analyticsMode === "1" ? 30 * 86400 : 0,
    });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  const isTaggedViewer = pathname === TAGGED_VIEWER_PATH
    || locales.some((locale) => pathname === `/${locale}${TAGGED_VIEWER_PATH}`);
  const intlMiddleware = buildIntlMiddleware(!isTaggedViewer);
  const response = await intlMiddleware(request);
  const fromChatgpt = isChatgptArrival(request.url, request.headers.get("referer"));
  if ((fromChatgpt || isSafariArrival(request.headers.get("user-agent"))) && !await verifyChatgptGrant(request.cookies.get(CHATGPT_COOKIE)?.value)) {
    const grant = await createChatgptGrant(Date.now(), fromChatgpt ? "chatgpt" : "safari");
    if (grant) {
      response.headers.append("Set-Cookie", `${CHATGPT_COOKIE}=${grant}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${CHATGPT_MAX_AGE}${request.nextUrl.protocol === "https:" ? "; Secure" : ""}`);
      response.headers.set("Cache-Control", "private, no-store");
    }
  }
  return response;
}

export const config = {
  matcher: [
    "/auth/complete",
    "/((?!api|_next|_vercel|.*\\..*).*)",
  ],
};
