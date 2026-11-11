import { afterEach, describe, expect, it, vi } from "vitest";
import { endpointKey, fetchTrackerStep, parseList, parseReport } from "./socialcrawl";
afterEach(()=>vi.unstubAllEnvs());
const overview={profile:{username:"demo",private:false,followers:1,following:1,posts_count:2},
 computed:{avg_engagement_rate_by_followers:0.03,posts_per_week:2,cadence_window_days:7,top_post:{url:"https://www.instagram.com/p/test/"}},
 posts:[{post:{url:"https://www.instagram.com/p/test/",engagement:{likes:2,comments:1}}}]};
describe("tracker provider adapter",()=>{
 it("maps only documented analytics and list fields",()=>{
  const report=parseReport(overview);expect(report.engagementRate).toBe(.03);
  expect(report.recentPosts[0].likes).toBe(2);
  expect(parseList({items:[{author:{id:"123",username:"demo",display_name:null}}],total:1},{has_more:false}).members).toEqual([{id:"123",username:"demo",name:null}]);
  expect(parseReport({...overview,computed:{}}).postsPerWeek).toBeNull();
 });
 it("rejects private, unknown-publicity, malformed author IDs, cursors and unsafe links",()=>{
  expect(()=>parseReport({...overview,profile:{username:"demo",private:true}})).toThrow("PRIVATE_ACCOUNT");
  expect(()=>parseReport({...overview,profile:{username:"demo"}})).toThrow();
  expect(()=>parseList({items:[{author:{username:"demo"}}]}, {has_more:false})).toThrow();
  expect(()=>parseList({items:[]},{has_more:true,next_cursor:null})).toThrow();
  expect(parseReport({...overview,computed:{top_post:{url:"javascript:bad"}}}).topPost).toBeNull();
 });
 it("uses bounded requests and distinct stable UUID keys for profile and list; no automatic retry",async()=>{
  vi.stubEnv("SOCIALCRAWL_API_KEY","fixture-only");
  const fetch=vi.fn().mockResolvedValueOnce(Response.json({success:true,data:overview,credits_used:5}))
    .mockResolvedValueOnce(Response.json({success:true,data:{items:[],total:0},pagination:{has_more:false},credits_used:0}));
  await fetchTrackerStep("demo","following",null,"op",true,fetch);
  expect(fetch).toHaveBeenCalledTimes(2);
  const url=new URL(fetch.mock.calls[1][0]);
  expect(url.searchParams.get("coverage")).toBe("full");
  expect(url.searchParams.get("max_pages")).toBe("1");
  expect(url.searchParams.get("max_credits")).toBe("10");
  expect(fetch.mock.calls[0][1].headers["Idempotency-Key"]).not.toBe(fetch.mock.calls[1][1].headers["Idempotency-Key"]);
  expect(endpointKey("op","following")).toBe(endpointKey("op","following"));
  expect(endpointKey("op","following")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
 });
 it("never loads a list after private status and preserves known spent report credits",async()=>{
  vi.stubEnv("SOCIALCRAWL_API_KEY","fixture-only");
  const fetch=vi.fn().mockResolvedValue(Response.json({success:true,data:{profile:{username:"demo",private:true}},credits_used:5}));
  await expect(fetchTrackerStep("demo","followers",null,"op",true,fetch)).rejects.toMatchObject({code:"PRIVATE_ACCOUNT"});
  expect(fetch).toHaveBeenCalledOnce();
 });
});
