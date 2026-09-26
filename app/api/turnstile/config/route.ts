import { NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";

export const dynamic = "force-dynamic";

export async function GET() {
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
