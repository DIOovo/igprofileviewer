import { NextResponse } from "next/server";
import { signOut } from "@/lib/auth/server";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";
import { localizedPath } from "@/lib/auth/paths";
import { defaultLocale, locales, type Locale } from "@/i18n/config";

export async function POST(request: Request) {
  const result = await signOut();
  if (!result.ok) {
    const configuration = result.reason === "configuration";
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: configuration ? "CONFIGURATION_ERROR" : "AUTH_ERROR",
          message: configuration ? "Sign out is not configured." : "We couldn't sign you out.",
        },
      },
      { status: configuration ? 503 : 502, headers: NO_STORE_HEADERS },
    );
  }
  const firstSegment = new URL(request.url).pathname.split("/")[1];
  const locale = locales.includes(firstSegment as Locale) ? firstSegment : defaultLocale;
  const response = NextResponse.redirect(new URL(localizedPath(locale, "/"), request.url), { status: 303 });
  // Do not attach later anonymous activity to the account that just signed out.
  response.cookies.set("_pv_uid", "", { path: "/", maxAge: 0 });
  return response;
}
