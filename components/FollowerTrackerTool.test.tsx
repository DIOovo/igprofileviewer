// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const m=vi.hoisted(()=>({session:vi.fn(),fetch:vi.fn(),locale:vi.fn()}));
vi.mock("@/lib/auth/client",()=>({authClient:{useSession:m.session}}));
vi.mock("next-intl",async()=>{const {getT}=await import("@/tests/intl-helpers");return {useLocale:m.locale,useTranslations:(ns:string)=>getT(ns)};});
vi.mock("./TurnstileWidget",()=>({default:({onTokenChange}:{onTokenChange:(s:string)=>void})=>
 <button type="button" onClick={()=>onTokenChange("fixture-token")}>Verify fixture</button>}));
import FollowerTrackerTool from "./FollowerTrackerTool";
const fixture={id:"aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",username:"demo",kind:"following",
 state:{report:null,members:[{id:"1",username:"one",name:null}],pages:1,total:2,status:"running",capturedAt:null,warnings:[]},
 changes:null,nextRefreshAt:null};
beforeEach(()=>{
 vi.clearAllMocks();vi.stubGlobal("fetch",m.fetch);
 m.locale.mockReturnValue("de");
 m.session.mockReturnValue({data:{user:{id:"fixture"}},isPending:false});
 m.fetch.mockImplementation(async(url:string,opts?:RequestInit)=>{
  if(url==="/api/turnstile/config")return Response.json({siteKey:"fixture",verificationRequired:true});
  if(opts?.method==="POST")return Response.json({result:fixture});
  return Response.json({history:[]});
 });
});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
describe("tracker tool",()=>{
 it("requires ScanInsta sign-in and preserves locale without any provider or verification request",()=>{
  m.session.mockReturnValue({data:null,isPending:false});
  render(<FollowerTrackerTool/>);
  expect(screen.getByRole("link",{name:"Sign in to ScanInsta"}).getAttribute("href")).toBe("/de/auth/sign-in?returnTo=%2Fde%2Ffollower-tracker");
  expect(m.fetch).not.toHaveBeenCalled();
 });
 it("shows cost before any lookup and requires a fresh verification for every paid continuation",async()=>{
  render(<FollowerTrackerTool/>);
  const submit=screen.getByRole("button",{name:"View list — up to 15 Credits"}) as HTMLButtonElement;
  expect((screen.getByRole("combobox") as HTMLSelectElement).value).toBe("following");
  expect(submit.disabled).toBe(true);expect(screen.getByText(/105 Credits maximum/)).toBeTruthy();
  fireEvent.click(await screen.findByText("Verify fixture"));
  fireEvent.change(screen.getByRole("textbox"),{target:{value:"demo"}});
  fireEvent.click(submit);fireEvent.click(submit);
  await screen.findByText("More pages available");
  const calls=()=>m.fetch.mock.calls.filter(([,opts])=>opts?.method==="POST");
  expect(calls()).toHaveLength(1);
  const next=screen.getByRole("button",{name:"Continue — 10 Credits"}) as HTMLButtonElement;
  expect(next.disabled).toBe(true);
  fireEvent.click(screen.getByText("Verify fixture"));fireEvent.click(next);
  await waitFor(()=>expect(calls()).toHaveLength(2));
  expect(JSON.parse(calls()[1][1].body)).toMatchObject({id:fixture.id,page:1,kind:"following",username:"demo"});
 });
 it("defaults to Followers in English and still lets users select Following",async()=>{
  m.locale.mockReturnValue("en");
  render(<FollowerTrackerTool/>);
  const list=screen.getByRole("combobox") as HTMLSelectElement;
  expect(list.value).toBe("followers");
  await screen.findByText("Verify fixture");
  fireEvent.change(list,{target:{value:"following"}});
  expect(list.value).toBe("following");
  expect(m.fetch.mock.calls.filter(([,opts])=>opts?.method==="POST")).toHaveLength(0);
 });
 it("does not query automatically when a saved snapshot is reopened",async()=>{
  m.fetch.mockImplementation(async(url:string,opts?:RequestInit)=>{
   if(url==="/api/turnstile/config")return Response.json({siteKey:"fixture",verificationRequired:true});
   if(opts?.method==="POST")throw new Error("must not query");
   return Response.json({history:[fixture]});
  });
  render(<FollowerTrackerTool/>);
  fireEvent.click(await screen.findByRole("button",{name:"Reopen"}));
  expect(screen.getByText("More pages available")).toBeTruthy();
  expect(m.fetch.mock.calls.filter(([,opts])=>opts?.method==="POST")).toHaveLength(0);
 });
});
