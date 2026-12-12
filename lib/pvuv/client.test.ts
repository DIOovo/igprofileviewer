// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { trackPlausible } from "@/lib/tracking";
import { setPvuvExcluded, trackLookupResult, trackPvuv } from "./client";

afterEach(() => { delete window.pvuv; delete window.plausible; setPvuvExcluded(false); });
describe("PVUV business events", () => {
  it("queues events even when Plausible and the PVUV script have not loaded", () => {
    trackPlausible("Profile: Success", { tool: "profile", username: "private_name", email: "private@example.com" });
    expect(window.pvuv?.q).toEqual([["event", "lookup_success", { tool: "profile" }]]);
  });
  it("does not count the purchase return page a second time", () => {
    window.pvuv = vi.fn((..._args: unknown[]) => {}); window.plausible = vi.fn();
    trackPlausible("Purchase: Complete", { provider: "dodo" });
    expect(window.plausible).toHaveBeenCalledOnce();
    expect(window.pvuv).not.toHaveBeenCalled();
  });
  it("keeps PVUV independent of a failed Plausible tracker", () => {
    window.pvuv = vi.fn((..._args: unknown[]) => {}); window.plausible = () => { throw Error("blocked"); };
    expect(() => trackPlausible("Checkout: Opened", { plan: "plus" })).not.toThrow();
    expect(window.pvuv).toHaveBeenCalledWith("event", "checkout_opened", { plan: "plus" });
  });
  it("distinguishes failures and exhausted allowance without sending user input", () => {
    window.pvuv = vi.fn((..._args: unknown[]) => {});
    trackLookupResult("story", { ok: false, error: { code: "FREE_VIEWER_DAILY_LIMIT_REACHED" } });
    expect(window.pvuv).toHaveBeenCalledWith("event", "lookup_failed", { tool: "story", error_code: "FREE_VIEWER_DAILY_LIMIT_REACHED" });
    expect(window.pvuv).toHaveBeenCalledWith("event", "free_limit_reached", { tool: "story", error_code: "FREE_VIEWER_DAILY_LIMIT_REACHED" });
    trackLookupResult("comment", { ok: false, error: { code: "INSUFFICIENT_CREDITS" } });
    expect(window.pvuv).not.toHaveBeenCalledWith("event", "free_limit_reached", { tool: "comment", error_code: "INSUFFICIENT_CREDITS" });
  });
  it("suppresses excluded accounts and tolerates blocked storage/scripts", () => {
    window.pvuv = vi.fn((..._args: unknown[]) => {}); setPvuvExcluded(true); trackPvuv("lookup_success");
    expect(window.pvuv).not.toHaveBeenCalled();
    window.plausible = vi.fn();
    trackPlausible("Quota: Upgrade Clicked", { tool: "profile" });
    expect(window.plausible).not.toHaveBeenCalled();
  });
  it("sends a single named upgrade event to each tracker", () => {
    window.pvuv = vi.fn((..._args: unknown[]) => {});
    window.plausible = vi.fn();
    const props = { tool: "profile", error_code: "FREE_VIEWER_DAILY_LIMIT_REACHED" };
    trackPlausible("Quota: Upgrade Clicked", props);
    expect(window.pvuv).toHaveBeenCalledExactlyOnceWith("event", "quota_upgrade_clicked", props);
    expect(window.plausible).toHaveBeenCalledExactlyOnceWith("Quota: Upgrade Clicked", { props });
  });
});
