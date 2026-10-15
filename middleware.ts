import { createNeonAuth } from "@neondatabase/auth/next/server";
import createIntlMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { getNeonAuthConfig } from "@/lib/auth/config";
import { locales, defaultLocale } from "@/i18n/config";

function buildIntlMiddleware() {
  return createIntlMiddleware({
    locales,
    defaultLocale,
    localePrefix: "as-needed",
    localeDetection: false,
  });
}

function buildAuthMiddleware() {
  const config = getNeonAuthConfig();
  if (!config) return null;
  return createNeonAuth(config).middleware({ loginUrl: "/auth/sign-in" });
}

export default function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isAuthRoute = pathname === "/auth/complete"
    || locales.some((locale) => pathname === `/${locale}/auth/complete`);
  if (isAuthRoute) {
    const authMiddleware = buildAuthMiddleware();
    if (authMiddleware) {
      return authMiddleware(request);
    }
  }

  const intlMiddleware = buildIntlMiddleware();
  return intlMiddleware(request);
}

export const config = {
  matcher: [
    "/auth/complete",
    "/((?!api|_next|_vercel|favicon\\.ico|robots\\.txt|sitemap\\.xml).*)",
  ],
};
