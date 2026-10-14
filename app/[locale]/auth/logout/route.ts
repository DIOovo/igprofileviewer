import { NextResponse } from "next/server";
import { signOut } from "@/lib/auth/server";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";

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
  return NextResponse.redirect(new URL("/", request.url), { status: 303 });
}
