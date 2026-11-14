import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { requestChatgptGrant, requestOfferSource, CHATGPT_EXPERIMENT } from "@/lib/experiments/chatgpt";
import { createEntitlementStoreFromEnv } from "@/lib/entitlements/store";
import { NO_STORE_HEADERS } from "@/lib/security/response-headers";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const id = await requestChatgptGrant(request);
  if (!id) return NextResponse.json({ eligible: false }, { headers: NO_STORE_HEADERS });
  if (new URL(request.url).searchParams.get("eligibility") === "1") return NextResponse.json({ eligible: true, remaining: null, limit: 3, source: await requestOfferSource(request), experiment: CHATGPT_EXPERIMENT }, { headers: NO_STORE_HEADERS });
  try {
    const store = createEntitlementStoreFromEnv();
    if (!store?.getChatgptFreeRemaining) throw new Error("QUOTA_UNAVAILABLE");
    const ip = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
    const hash = createHmac("sha256", (process.env.ENTITLEMENT_HASH_SECRET?.trim() || process.env.TURNSTILE_SECRET_KEY!)).update(ip).digest("hex");
    const remaining = await store.getChatgptFreeRemaining(id, hash);
    return NextResponse.json({ eligible: true, remaining, limit: 3, source: await requestOfferSource(request), experiment: CHATGPT_EXPERIMENT }, { headers: NO_STORE_HEADERS });
  } catch { return NextResponse.json({ eligible: false, unavailable: true }, { status: 503, headers: NO_STORE_HEADERS }); }
}
