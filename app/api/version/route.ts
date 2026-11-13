import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export function GET() {
  return NextResponse.json({
    commit: process.env.SCANINSTA_RELEASE_SHA ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "unknown",
    analytics: "pvuv-business-events-v1",
  }, { headers: { "Cache-Control": "no-store" } });
}
