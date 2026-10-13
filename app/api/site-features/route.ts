import { NextResponse } from "next/server";
import { isFreeTierEnabled } from "@/lib/feature-flags";

export const dynamic = "force-dynamic";

export async function GET() {
  const freeTierEnabled = await isFreeTierEnabled();
  return NextResponse.json({ freeTierEnabled });
}
