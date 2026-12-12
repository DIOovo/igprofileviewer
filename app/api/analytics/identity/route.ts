import { NextResponse } from "next/server";
import { getNeonAuth } from "@/lib/auth/server";
import { createDatabaseFromEnv } from "@/lib/db";
import { ensureAppUser } from "@/lib/db/entitlements";
import { hasInternalAnalyticsCookie } from "@/lib/analytics/internal";
import { eventId, excludedUser, isInternalAnalyticsAccount, pvuvEvent, visitorId } from "@/lib/pvuv/server";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return NextResponse.json({ error: "INVALID_ORIGIN" }, { status: 403, headers });
  }
  if (hasInternalAnalyticsCookie(request)) return NextResponse.json({ excluded: true }, { headers });
  try {
    const auth = getNeonAuth();
    const session = auth ? await auth.getSession() : null;
    const user = session?.data?.user;
    if (!user?.id) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
    if (excludedUser(user.email, String(user.id))) return NextResponse.json({ excluded: true }, { headers });
    const db = createDatabaseFromEnv();
    if (!db) return NextResponse.json({ error: "UNAVAILABLE" }, { status: 503, headers });
    const accountId = await ensureAppUser(db, { providerUserId: String(user.id), email: user.email ?? null });
    if (await isInternalAnalyticsAccount(db, accountId)) return NextResponse.json({ excluded: true }, { headers });
    const vid = visitorId(request);
    const now = Date.now();
    const events = [pvuvEvent({ name: "authenticated", id: eventId("auth", accountId, vid ?? "", new Date(now).toISOString().slice(0, 10)), user_id: accountId, visitor_id: vid })];
    const created = new Date(user.createdAt).getTime();
    const since = Date.parse(process.env.PVUV_TRACKING_SINCE ?? "");
    // Only verified provider creation dates after rollout count as new signups.
    if (Number.isFinite(since) && created >= since && created <= now && now - created < 7 * 86400_000) {
      events.push(pvuvEvent({ name: "signup", id: eventId("signup", accountId), user_id: accountId, visitor_id: vid, ts: created }));
    }
    await Promise.all(events);
    return NextResponse.json({ userId: accountId, excluded: false }, { headers });
  } catch {
    return NextResponse.json({ error: "UNAVAILABLE" }, { status: 503, headers });
  }
}
