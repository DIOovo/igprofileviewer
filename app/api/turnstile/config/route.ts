import { NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";

export const dynamic = "force-dynamic";

export async function GET() {
  const mockEnabled =
    process.env.NODE_ENV !== "production" && process.env.ENABLE_MOCK === "1";
  if (mockEnabled) {
    return NextResponse.json(
      { siteKey: null, verificationRequired: false },
      { headers: NO_STORE_HEADERS },
    );
  }

  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  if (!siteKey) {
    return NextResponse.json(
      { error: { code: "CONFIGURATION_ERROR" } },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { siteKey, verificationRequired: true },
    { headers: NO_STORE_HEADERS },
  );
}
