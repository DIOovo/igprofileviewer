import { afterEach, describe, expect, it, vi } from "vitest";
import { claimTrackerBudget } from "./budget";
afterEach(()=>vi.unstubAllEnvs());
describe("global paid tracker cost ceiling",()=>{
 it("fails closed without Redis or on a Redis failure",async()=>{
  vi.stubEnv("UPSTASH_REDIS_REST_URL","");vi.stubEnv("KV_REST_API_URL","");
  expect(await claimTrackerBudget(15)).toBe(false);
  vi.stubEnv("UPSTASH_REDIS_REST_URL","https://fixture.invalid");vi.stubEnv("UPSTASH_REDIS_REST_TOKEN","fixture");
  expect(await claimTrackerBudget(15,vi.fn().mockRejectedValue(new Error("offline")))).toBe(false);
 });
 it("uses one atomic UTC budget operation and respects an exhausted budget",async()=>{
  vi.stubEnv("UPSTASH_REDIS_REST_URL","https://fixture.invalid");vi.stubEnv("UPSTASH_REDIS_REST_TOKEN","fixture");
  vi.stubEnv("TRACKER_PROVIDER_DAILY_CREDIT_CAP","500");
  const fetch=vi.fn().mockResolvedValue(Response.json({result:0}));
  expect(await claimTrackerBudget(15,fetch)).toBe(false);
  const args=JSON.parse(fetch.mock.calls[0][1].body);
  expect(args[0]).toBe("EVAL");expect(args[4]).toBe(15);expect(args[5]).toBe(500);
  expect(args[3]).toMatch(/^follower-tracker:provider-budget:\d{4}-\d{2}-\d{2}$/);
  expect(args[1]).toContain('n+tonumber(ARGV[1])>tonumber(ARGV[2])');
 });
});
