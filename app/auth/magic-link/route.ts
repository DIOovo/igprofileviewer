import { NextResponse } from "next/server";
import { signInWithMagicLink } from "@/lib/auth/server";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!email || email.length > 254) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_EMAIL", message: "Enter a valid email address." } },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  const result = await signInWithMagicLink(email, new URL("/auth/complete", request.url).toString(), request);
  if (!result.ok) {
    const configuration = result.reason === "configuration";
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: configuration ? "CONFIGURATION_ERROR" : "AUTH_ERROR",
          message: configuration ? "Sign in is not configured." : "We couldn't send the sign-in link.",
        },
      },
      { status: configuration ? 503 : 502, headers: NO_STORE_HEADERS },
    );
  }
  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
