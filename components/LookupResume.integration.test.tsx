// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const session=vi.hoisted(()=>({signedIn:false}));
vi.mock("@/lib/auth/client",()=>({authClient:{useSession:()=>({data:session.signedIn?{user:{id:"test-user"}}:null})}}));
vi.mock("next-intl",async()=>{const {getT}=await import("@/tests/intl-helpers");return {useTranslations:(ns:string)=>getT(ns),useLocale:()=>"en"};});
vi.mock("./useChatgptOffer",()=>({useChatgptOffer:()=>({eligible:false,remaining:0}),ChatgptOfferNotice:()=>null}));
vi.mock("./PaymentMethodChoice",()=>({default:()=>null,createPassOperationId:()=>undefined,notifyEntitlementsChanged:()=>{}}));
vi.mock("./useEntitlementGate",()=>({useEntitlementSummary:()=>null,isEntitlementMissing:()=>false}));
vi.mock("./TurnstileWidget",()=>({default:()=>null}));
import Story from "./AnonymousStoryViewerTool";
import Highlights from "./HighlightsViewerTool";
beforeEach(()=>{sessionStorage.clear();session.signedIn=false;vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({siteKey:"test",freeTierEnabled:true}),{status:200})));});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it.each([["Story",Story,"/api/stories"],["Highlights",Highlights,"/api/highlights"]] as const)("restores the actual %s form after login without making a lookup",async(_name,Component,api)=>{
 const view=render(<Component/>);
 fireEvent.change(screen.getByRole("textbox"),{target:{value:"@NASA"}});
 view.unmount();session.signedIn=true;
 render(<Component/>);
 await waitFor(()=>expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("nasa"));
 expect(screen.getByText(/No lookup has been started automatically/)).toBeTruthy();
 expect(vi.mocked(fetch).mock.calls.some(([path])=>String(path)===api)).toBe(false);
});
