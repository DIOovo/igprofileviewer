import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { createDatabaseFromEnv } from "@/lib/db";
import { resolveAuthenticatedBillingIdentity } from "@/lib/entitlements/identity";
import { createEntitlementStoreFromEnv } from "@/lib/entitlements/store";
import { normalizeInstagramUsername } from "@/lib/profile/username";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { publicSnapshot, runTrackerStep, type StoredSnapshot } from "@/lib/follower-tracker/service";
import { TrackerProviderError } from "@/lib/follower-tracker/socialcrawl";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const reply = (body: unknown, status = 200) => NextResponse.json(body,{ status,headers:{"Cache-Control":"no-store"} });
export async function GET() {
  try {
    const identity = await resolveAuthenticatedBillingIdentity();
    if (!identity) return reply({error:"AUTH_REQUIRED"},401);
    const db = createDatabaseFromEnv();
    if (!db) return reply({error:"CONFIGURATION_ERROR"},503);
    await db.query("select public.recover_follower_tracker_leases($1::uuid)",[identity.accountId]);
    const rows = await db.query<StoredSnapshot & Record<string,unknown>>(
      "select * from public.follower_tracker_snapshots where account_id=$1::uuid order by created_at desc limit 20",
      [identity.accountId]);
    return reply({history:await Promise.all(rows.map(row=>publicSnapshot(db,identity.accountId,row)))});
  } catch { return reply({error:"UNAVAILABLE"},503); }
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply({error:"FORBIDDEN"},403);
  if (Number(request.headers.get("content-length"))>4096) return reply({error:"INVALID_REQUEST"},400);
  try {
    const identity = await resolveAuthenticatedBillingIdentity();
    if (!identity) return reply({error:"AUTH_REQUIRED"},401);
    const body = await request.json().catch(()=>null);
    const username = normalizeInstagramUsername(body?.username);
    if (!username || typeof body?.id!=="string" || !uuid.test(body.id) || !["followers","following"].includes(body?.kind)
      || !Number.isInteger(body?.page) || body.page<0 || body.page>=10) return reply({error:"INVALID_REQUEST"},400);
    const db=createDatabaseFromEnv(), store=createEntitlementStoreFromEnv();
    const secret=process.env.ENTITLEMENT_HASH_SECRET || process.env.TURNSTILE_SECRET_KEY;
    if (!db || !store || !secret || !process.env.SOCIALCRAWL_API_KEY || !process.env.TURNSTILE_SECRET_KEY) return reply({error:"CONFIGURATION_ERROR"},503);
    const ip=request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
      || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const verification=await verifyTurnstileToken(body.turnstileToken,process.env.TURNSTILE_SECRET_KEY,
      {expectedAction:"follower_tracker",remoteIp:ip});
    if (!verification.ok) return reply({error:verification.error.code},verification.status);
    const hash=(value:string)=>createHmac("sha256",secret).update(value).digest("hex");
    if (!(await store.claimTurnstileToken(hash(body.turnstileToken)))) return reply({error:"BOT_VERIFICATION_REQUIRED"},403);
    if (await store.incrementBaseRate(hash(ip))>60) return reply({error:"RATE_LIMITED"},429);
    const result=await runTrackerStep(db,{
      accountId:identity.accountId,id:body.id,username,kind:body.kind,page:body.page,
      plan:identity.plan,targetHash:hash(username+":"+body.kind),
    });
    return reply({result});
  } catch (error) {
    const text=error instanceof Error ? error.message : "";
    const code=["INSUFFICIENT_CREDITS","IN_PROGRESS","LEASE_EXPIRED","FORBIDDEN","INVALID_REQUEST"].find(c=>text.includes(c));
    if (code) return reply({error:code},code==="INSUFFICIENT_CREDITS"?402:code==="FORBIDDEN"?403:409);
    if(error instanceof TrackerProviderError) return reply({error:error.code},
      error.code==="PRIVATE_ACCOUNT"?403:error.code==="NOT_FOUND"?404:error.code==="RATE_LIMITED"?429:503);
    return reply({error:"UNAVAILABLE"},503);
  }
}
