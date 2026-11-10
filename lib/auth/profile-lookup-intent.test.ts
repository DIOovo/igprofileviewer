// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { consumeProfileLookupIntent, saveProfileLookupIntent } from "./profile-lookup-intent";

beforeEach(() => { sessionStorage.clear(); vi.restoreAllMocks(); });

describe("temporary profile lookup intent", () => {
  it("normalizes a valid username and consumes it only once", () => {
    expect(saveProfileLookupIntent("@NASA", "de")).toBe(true);
    expect(consumeProfileLookupIntent("de")).toBe("nasa");
    expect(consumeProfileLookupIntent("de")).toBeNull();
  });
  it("rejects invalid targets and locales", () => {
    expect(saveProfileLookupIntent("bad/name", "en")).toBe(false);
    expect(saveProfileLookupIntent("nasa", "unknown")).toBe(false);
  });
  it("discards expired, corrupt or mismatched state", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1000);
    saveProfileLookupIntent("nasa", "en");
    now.mockReturnValue(1000 + 31 * 60 * 1000);
    expect(consumeProfileLookupIntent("en")).toBeNull();
    sessionStorage.setItem("profile-lookup-intent", "not-json");
    expect(consumeProfileLookupIntent("en")).toBeNull();
    saveProfileLookupIntent("nasa", "de");
    expect(consumeProfileLookupIntent("fr")).toBeNull();
  });
});
