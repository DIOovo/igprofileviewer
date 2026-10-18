// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return { useTranslations: (ns: string) => getT(ns) };
});

import PassCheckoutStatus from "@/components/PassCheckoutStatus";
import { metadata } from "./page";

const INTENT_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

beforeEach(() => sessionStorage.clear());

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Billing success page", () => {
  it("stays pending while the webhook grant is unavailable", () => {
    sessionStorage.setItem("scaninsta:pass-checkout-confirmation", JSON.stringify({
      version: 1,
      intentId: INTENT_ID,
      passesBefore: 1,
      returnTo: "/post-viewer",
      createdAt: Date.now(),
    }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ passesRemaining: 1 }), { status: 200 },
    )));
    render(<PassCheckoutStatus intentId={INTENT_ID} returnTo="/post-viewer" />);
    expect(screen.getByRole("heading", { name: "Confirming your payment" })).toBeTruthy();
    expect(screen.getByText(/does not grant a Pass by itself/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Return to your tool" }).getAttribute("href"))
      .toBe("/post-viewer");
  });

  it("shows the verified Pass balance only after the server balance increases", async () => {
    sessionStorage.setItem("scaninsta:pass-checkout-confirmation", JSON.stringify({
      version: 1,
      intentId: INTENT_ID,
      passesBefore: 1,
      returnTo: "/highlights-viewer",
      createdAt: Date.now(),
    }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ passesRemaining: 2 }), { status: 200 },
    )));
    render(<PassCheckoutStatus intentId={INTENT_ID} returnTo="/highlights-viewer" />);
    expect(await screen.findByRole("heading", { name: "Pass balance updated" })).toBeTruthy();
    expect(screen.getByText("Your verified account balance is now 2 One-Time Pass(es).")).toBeTruthy();
    await waitFor(() => expect(
      sessionStorage.getItem("scaninsta:pass-checkout-confirmation"),
    ).toBeNull());
  });

  it("grants nothing itself and is excluded from search indexing", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<PassCheckoutStatus returnTo="/" />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
