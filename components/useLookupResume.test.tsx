// @vitest-environment jsdom
import { StrictMode, useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { saveToolLookupIntent } from "@/lib/auth/tool-lookup-intent";
import { useLookupResume } from "./useLookupResume";
const track = vi.hoisted(()=>vi.fn());
vi.mock("@/lib/pvuv/client",()=>({trackPvuv:track}));
function Tool({signedIn, tool="story"}: {signedIn:boolean;tool?:"story"|"highlights"}) {
  const [value,setValue]=useState("");
  const resume=useLookupResume(tool,"en",signedIn,setValue);
  return <><input aria-label="username" value={value} onChange={e=>{setValue(e.target.value);resume.remember(e.target.value)}}/>{resume.restored && <p>Ready to continue</p>}</>;
}
beforeEach(()=>{sessionStorage.clear();track.mockClear();});afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it("restores only after authentication, once under StrictMode, without querying or revealing the username",async()=>{
  const fetch=vi.fn();vi.stubGlobal("fetch",fetch);
  saveToolLookupIntent("story","en","@NASA");
  const view=render(<StrictMode><Tool signedIn={false}/></StrictMode>);
  expect((screen.getByLabelText("username") as HTMLInputElement).value).toBe("");
  view.rerender(<StrictMode><Tool signedIn={true}/></StrictMode>);
  await waitFor(()=>expect((screen.getByLabelText("username") as HTMLInputElement).value).toBe("nasa"));
  expect(fetch).not.toHaveBeenCalled();
  expect(track).toHaveBeenCalledExactlyOnceWith("lookup_login_return",{tool:"story",signed_in:true});
  expect(JSON.stringify(track.mock.calls)).not.toContain("nasa");
});
it("keeps a typed guest draft through unmount and return",async()=>{
  const first=render(<Tool signedIn={false} tool="highlights"/>);
  fireEvent.change(screen.getByLabelText("username"),{target:{value:"@NASA"}});first.unmount();
  render(<Tool signedIn={true} tool="highlights"/>);
  await waitFor(()=>expect((screen.getByLabelText("username") as HTMLInputElement).value).toBe("nasa"));
});
it("does not count a signed-in user's normal refresh as a login return",()=>{
  const view=render(<Tool signedIn={true}/>);
  fireEvent.change(screen.getByLabelText("username"),{target:{value:"nasa"}});view.unmount();
  render(<Tool signedIn={true}/>);
  expect(track).not.toHaveBeenCalled();
});
