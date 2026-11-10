// @vitest-environment jsdom
import { StrictMode } from "react";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PurchaseCompleteTracker from "./PurchaseCompleteTracker";
const intentId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); delete window.plausible; });
describe("purchase completion analytics", () => {
  it.each(["dodo", "waffo"] as const)("sends once only after a server permit, even through Strict Mode and refresh: %s", async (provider) => {
    let claimed = false;
    window.plausible = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async () => {
      const state = claimed ? "already_claimed" : "ready"; claimed = true;
      return Response.json({ state, props: { provider, plan: "credits_1000", billing: "one_time" } });
    }));
    const first = render(<StrictMode><PurchaseCompleteTracker provider={provider} intentId={intentId} /></StrictMode>);
    await waitFor(() => expect(window.plausible).toHaveBeenCalledTimes(1));
    first.unmount();
    render(<PurchaseCompleteTracker provider={provider} intentId={intentId} />);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    expect(window.plausible).toHaveBeenCalledExactlyOnceWith("Purchase: Complete", {
      props: { provider, plan: "credits_1000", billing: "one_time" },
    });
    expect(JSON.stringify(vi.mocked(window.plausible!).mock.calls)).not.toContain(intentId);
  });
  it.each(["pending", "already_claimed"])("does not emit for %s", async (state) => {
    window.plausible = vi.fn();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ state })));
    render(<PurchaseCompleteTracker provider="dodo" intentId={intentId} />);
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    expect(window.plausible).not.toHaveBeenCalled();
  });
  it("does not emit or request without a valid intent or a tracker", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<PurchaseCompleteTracker provider="waffo" intentId="invalid" />);
    render(<PurchaseCompleteTracker provider="dodo" intentId={intentId} />);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("does not infer success from a network error", async () => {
    window.plausible = vi.fn();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    render(<PurchaseCompleteTracker provider="dodo" intentId={intentId} />);
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    expect(window.plausible).not.toHaveBeenCalled();
  });
});
