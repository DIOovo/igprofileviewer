import { describe, expect, it } from "vitest";
import { appendPage, compareSnapshots, emptyState, type Report, type SnapshotState } from "./model";
const member=(id:string,username=id)=>({id,username,name:null});
const report={username:"demo",followers:2,following:2,postsCount:0,sampledPosts:0,
 engagementRate:null,postsPerWeek:null,windowDays:null,topPost:null,recentPosts:[]} satisfies Report;
describe("tracker snapshot integrity",()=>{
 it("creates a baseline only after the count matches a cursor-exhausted, warning-free list",()=>{
  const state=appendPage({...emptyState(),report},{members:[member("1"),member("2")],total:2,cursor:null,warnings:[]},"following","2026-11-10T00:00:00Z");
  expect(state.status).toBe("complete");expect(compareSnapshots(null,state)).toBeNull();
 });
 it("compares by stable IDs, not changed usernames; times are observation times",()=>{
  const before=appendPage({...emptyState(),report},{members:[member("1"),member("2")],total:2,cursor:null,warnings:[]},"followers","2026-11-10T00:00:00Z");
  const after=appendPage({...emptyState(),report},{members:[member("1","renamed"),member("3")],total:2,cursor:null,warnings:[]},"followers","2026-11-11T00:00:00Z");
  const diff=compareSnapshots(before,after)!;
  expect(diff.added.map(m=>m.id)).toEqual(["3"]);expect(diff.missing.map(m=>m.id)).toEqual(["2"]);
  expect(diff.firstObservedAt).toBe("2026-11-11T00:00:00Z");
 });
 it.each(["shortfall","warning","unknown","changed"])("never infers unfollows from %s",kind=>{
  const state=appendPage({...emptyState(),report:kind==="unknown"?{...report,following:null}:report},
    {members:[member("1")],total:kind==="unknown"?null:kind==="changed"?1:2,cursor:null,warnings:kind==="warning"?["limited"]:[]},"following","now");
  expect(state.status).toBe("incomplete");expect(compareSnapshots(state,state)).toBeNull();
 });
 it("deduplicates pages and enforces the page cap and repeated cursor stop",()=>{
  let state:SnapshotState={...emptyState(),report};
  state=appendPage(state,{members:[member("1")],total:2,cursor:"next",warnings:[]},"followers","now");
  state=appendPage(state,{members:[member("1")],total:2,cursor:"next",warnings:[]},"followers","now");
  expect(state.members).toHaveLength(1);expect(state.status).toBe("incomplete");
  expect(state.warnings).toContain("cursor_repeated");
  state=appendPage({...emptyState(),report,pages:9},{members:[],total:2,cursor:"other",warnings:[]},"following","now");
  expect(state.pages).toBe(10);expect(state.status).toBe("incomplete");expect(state.cursor).toBeNull();
 });
});
