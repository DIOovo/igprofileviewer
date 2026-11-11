import { describe, expect, it, vi } from "vitest";
import { runTrackerStep, publicSnapshot } from "./service";
import { emptyState } from "./model";
const row={id:"job",username:"demo",kind:"following" as const,state:emptyState(),
 created_at:"2026-11-10T00:00:00Z",updated_at:"2026-11-10T00:00:00Z",lease:"secret-lease",step_id:"step"};
const input={accountId:"account",id:"job",username:"demo",kind:"following" as const,page:0,plan:"free",targetHash:"hash"};
describe("tracker operation recovery",()=>{
 it("refunds when the global ceiling is exhausted, without calling a provider",async()=>{
  const db={query:vi.fn().mockResolvedValueOnce([{result:{replay:false,snapshot:row}}]).mockResolvedValue([])};
  const provider=vi.fn();
  await expect(runTrackerStep(db,input,provider,async()=>false)).rejects.toMatchObject({code:"PROVIDER_BUDGET_REACHED"});
  expect(provider).not.toHaveBeenCalled();
  expect(db.query.mock.calls[1][1]?.slice(-2)).toEqual([0,false]);
 });
 it("replays committed results without provider or credit calls and hides internal tokens",async()=>{
  const db={query:vi.fn().mockResolvedValueOnce([{result:{replay:true,snapshot:row}}]).mockResolvedValue([])};
  const provider=vi.fn();
  const result=await runTrackerStep(db,input,provider,async()=>true);
  expect(provider).not.toHaveBeenCalled();expect(result.reused).toBe(true);
  expect(JSON.stringify(result)).not.toContain("secret-lease");expect("cursor" in result.state).toBe(false);
 });
 it("refunds on provider failure through the database finalizer",async()=>{
  const db={query:vi.fn().mockResolvedValueOnce([{result:{replay:false,snapshot:row}}]).mockResolvedValue([])};
  const provider=vi.fn().mockRejectedValue(new Error("network"));
  await expect(runTrackerStep(db,input,provider,async()=>true)).rejects.toThrow("network");
  expect(db.query.mock.calls[1][1]?.slice(0,4)).toEqual(["account","job","secret-lease",JSON.stringify(emptyState())]);
  expect(db.query.mock.calls[1][0]).toContain("false");
 });
 it("does not release or double-commit when a finalization response is uncertain",async()=>{
  const db={query:vi.fn().mockResolvedValueOnce([{result:{replay:false,snapshot:row}}]).mockRejectedValue(new Error("lost response"))};
  const provider=vi.fn().mockResolvedValue({report:null,page:{members:[],total:0,cursor:null,warnings:[]},credits:10});
  await expect(runTrackerStep(db,input,provider,async()=>true)).rejects.toThrow("lost response");
  expect(db.query).toHaveBeenCalledTimes(2);expect(db.query.mock.calls[1][0]).toContain("true");
 });
 it("scopes historical comparisons to the authenticated account",async()=>{
  const db={query:vi.fn().mockResolvedValue([])};
  await publicSnapshot(db,"account",row);
  expect(db.query.mock.calls[0][1]?.[0]).toBe("account");
 });
});
