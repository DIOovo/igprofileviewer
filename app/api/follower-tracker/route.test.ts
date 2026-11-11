import { beforeEach, describe, expect, it, vi } from "vitest";
const m=vi.hoisted(()=>({identity:vi.fn(),db:vi.fn(),store:vi.fn(),verify:vi.fn(),run:vi.fn(),view:vi.fn()}));
vi.mock("@/lib/entitlements/identity",()=>({resolveAuthenticatedBillingIdentity:m.identity}));
vi.mock("@/lib/db",()=>({createDatabaseFromEnv:m.db}));
vi.mock("@/lib/entitlements/store",()=>({createEntitlementStoreFromEnv:m.store}));
vi.mock("@/lib/security/turnstile",()=>({verifyTurnstileToken:m.verify}));
vi.mock("@/lib/follower-tracker/service",()=>({runTrackerStep:m.run,publicSnapshot:m.view}));
import { POST, GET } from "./route";
const id="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const request=(extra={},origin="https://scaninsta.com")=>new Request("https://scaninsta.com/api/follower-tracker",{
 method:"POST",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify({username:"@Demo",kind:"following",page:0,id,turnstileToken:"fixture",...extra}),
});
beforeEach(()=>{
 vi.clearAllMocks();
 vi.stubEnv("ENTITLEMENT_HASH_SECRET","fixture-only");vi.stubEnv("TURNSTILE_SECRET_KEY","fixture-only");vi.stubEnv("SOCIALCRAWL_API_KEY","fixture-only");
 m.identity.mockResolvedValue({kind:"account",accountId:"owner",plan:"free"});
 m.db.mockReturnValue({query:vi.fn().mockResolvedValue([])});
 m.store.mockReturnValue({claimTurnstileToken:vi.fn().mockResolvedValue(true),incrementBaseRate:vi.fn().mockResolvedValue(1)});
 m.verify.mockResolvedValue({ok:true});m.run.mockResolvedValue({id});
});
describe("authenticated bounded tracker API",()=>{
 it("requires ScanInsta sign-in before provider, billing or verification work",async()=>{
  m.identity.mockResolvedValue(null);
  expect((await POST(request())).status).toBe(401);expect((await GET()).status).toBe(401);
  expect(m.run).not.toHaveBeenCalled();expect(m.verify).not.toHaveBeenCalled();
 });
 it("rejects CSRF, invalid page jumps and cursors supplied as arbitrary state",async()=>{
  expect((await POST(request({},"https://evil.invalid"))).status).toBe(403);
  for(const page of [-1,10,1.5,"1"])expect((await POST(request({page}))).status).toBe(400);
  expect(m.run).not.toHaveBeenCalled();
 });
 it("rejects unverifiable or replayed Turnstile tokens without provider work",async()=>{
  m.verify.mockResolvedValue({ok:false,error:{code:"BOT_VERIFICATION_REQUIRED"},status:403});
  expect((await POST(request())).status).toBe(403);expect(m.run).not.toHaveBeenCalled();
  m.verify.mockResolvedValue({ok:true});
  m.store.mockReturnValue({claimTurnstileToken:vi.fn().mockResolvedValue(false)});
  expect((await POST(request())).status).toBe(403);expect(m.run).not.toHaveBeenCalled();
 });
 it("normalizes the username, ignores forged identity and cursor, binds to the authenticated owner",async()=>{
  expect((await POST(request({accountId:"attacker",cursor:"forged"}))).status).toBe(200);
  expect(m.run.mock.calls[0][1]).toMatchObject({accountId:"owner",username:"demo",kind:"following",page:0,id});
  expect(m.run.mock.calls[0][1]).not.toHaveProperty("cursor");
  expect(m.verify).toHaveBeenCalledWith("fixture","fixture-only",expect.objectContaining({expectedAction:"follower_tracker"}));
 });
 it("does not silently use Passes or bypass insufficient Credits",async()=>{
  m.run.mockRejectedValue(new Error("INSUFFICIENT_CREDITS"));
  expect((await POST(request())).status).toBe(402);
 });
});
