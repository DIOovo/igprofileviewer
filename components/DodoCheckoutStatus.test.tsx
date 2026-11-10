// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return { useTranslations: (ns: string) => getT(ns), useLocale: () => "de" };
});
import DodoCheckoutStatus from "./DodoCheckoutStatus";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("Dodo payment return page", () => {
  it("stays pending until this order has been fulfilled", () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ confirmed: false })));
    vi.stubGlobal("fetch", fetch);
    render(<DodoCheckoutStatus intentId="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" />);
    expect(screen.getByRole("heading", { name: "Confirming your payment" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Payment confirmed" })).toBeNull();
    expect(screen.getByRole("link", { name: "View my account" }).getAttribute("href")).toBe("/de/account");
  });
  it("confirms only after the server reports fulfillment for the intent", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ confirmed: true }))));
    render(<DodoCheckoutStatus intentId="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" />);
    expect(await screen.findByRole("heading", { name: "Payment confirmed" })).toBeTruthy();
  });
  it("does not query or confirm without an intent", () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    render(<DodoCheckoutStatus />);
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Confirming your payment" })).toBeTruthy();
  });
});
