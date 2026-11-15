// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { saveToolLookupIntent, consumeToolLookupIntent } from "./tool-lookup-intent";
import { normalizeAuthReturnTo } from "./paths";
beforeEach(() => { sessionStorage.clear(); vi.restoreAllMocks(); });
it("keeps the requested tool and locale, normalizes handles, and consumes once", () => {
  saveToolLookupIntent("story","de","https://www.instagram.com/NASA/");
  expect(consumeToolLookupIntent("highlights","de")).toBeNull();
  expect(consumeToolLookupIntent("story","en")).toBeNull();
  expect(consumeToolLookupIntent("story","de")).toBe("nasa");
  expect(consumeToolLookupIntent("story","de")).toBeNull();
});
it("clears invalid targets and ignores corrupt or expired drafts", () => {
  saveToolLookupIntent("story","en","nasa");
  saveToolLookupIntent("story","en","");
  expect(consumeToolLookupIntent("story","en")).toBeNull();
  const now = vi.spyOn(Date,"now").mockReturnValue(1000);
  saveToolLookupIntent("story","en","nasa"); now.mockReturnValue(1801000);
  expect(consumeToolLookupIntent("story","en")).toBeNull();
  sessionStorage.setItem("scaninsta:lookup:story:en","bad json");
  expect(consumeToolLookupIntent("story","en")).toBeNull();
});
it("does not throw when storage is blocked", () => {
  vi.spyOn(Storage.prototype,"setItem").mockImplementation(()=>{throw new Error("blocked")});
  expect(saveToolLookupIntent("story","en","nasa")).toBe(false);
});
it("preserves only exact localized tool destinations across authentication", () => {
  for(const prefix of ["","/de","/es","/fr","/pt-br"]) for(const path of ["/anonymous-story-viewer","/highlights-viewer","/post-viewer"]) expect(normalizeAuthReturnTo(prefix+path)).toBe(prefix+path);
  for(const path of ["//evil.example/highlights-viewer","/highlights-viewer?next=https://evil.example","/de/highlights-viewer#evil","/xx/highlights-viewer","/\\evil.example"]) expect(normalizeAuthReturnTo(path)).toBe("/");
});
