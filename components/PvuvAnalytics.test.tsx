// @vitest-environment jsdom
import { StrictMode } from "react";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), path: vi.fn(), ready: vi.fn() }));
vi.mock("@/lib/auth/client", () => ({ authClient: { useSession: mocks.session } }));
vi.mock("next/navigation", () => ({ usePathname: mocks.path }));
vi.mock("next/script", () => ({ default: (props: { onReady?: () => void }) => { mocks.ready.mockImplementation(props.onReady ?? (() => {})); return null; } }));
import PvuvAnalytics from "./PvuvAnalytics";
import { setPvuvExcluded } from "@/lib/pvuv/client";
beforeEach(() => {
  mocks.session.mockReturnValue({ data: null, isPending: false });
  mocks.path.mockReturnValue("/es/pricing");
});
afterEach(() => { cleanup(); delete window.pvuv; setPvuvExcluded(false); vi.unstubAllGlobals(); });
describe("shared PVUV analytics", () => {
  it("records the requested locale outside the translation provider", async () => {
    render(<PvuvAnalytics locale="es" />);
    await waitFor(() => expect(window.pvuv?.q).toContainEqual(["event", "pricing_view", { locale: "es" }]));
  });
  it("waits for the SDK cookie and resolves server identity once through Strict Mode", async () => {
    mocks.path.mockReturnValue("/");
    mocks.session.mockReturnValue({ data: { user: { id: "auth-user" } }, isPending: false });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ userId: "internal-account", excluded: false })));
    render(<StrictMode><PvuvAnalytics locale="en" /></StrictMode>);
    expect(fetch).not.toHaveBeenCalled();
    const { act } = await import("@testing-library/react");
    await act(async () => mocks.ready());
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    expect(window.pvuv?.q).toContainEqual(["identify", "internal-account"]);
  });
});
