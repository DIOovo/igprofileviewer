// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ useSession: vi.fn() }));
vi.mock("@/lib/auth/client", () => ({ authClient: { useSession: mocks.useSession } }));
vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return { useTranslations: (ns: string) => getT(ns), useLocale: () => "en" };
});
vi.mock("next/navigation", () => ({ usePathname: () => "/post-viewer" }));

import PaymentMethodChoice, { createPassOperationId } from "./PaymentMethodChoice";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("PaymentMethodChoice", () => {
  it("shows a Pass only for a signed-in account with a positive balance and requires selection", async () => {
    mocks.useSession.mockReturnValue({ data: { user: { id: "user" } } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ creditsRemaining: 0, passesRemaining: 2 }), { status: 200 },
    )));
    const onChange = vi.fn();
    render(<PaymentMethodChoice value="credits" onChange={onChange} currency="USD" />);
    const pass = await screen.findByRole("radio", { name: "Use 1 Pass (2 remaining)" });
    expect((screen.getByRole("radio", { name: "Use credits or free allowance" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(pass);
    expect(onChange).toHaveBeenCalledWith("pass");
  });

  it("shows the localized-price purchase link when no Pass is available", async () => {
    mocks.useSession.mockReturnValue({ data: null });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const onChange = vi.fn();
    render(<PaymentMethodChoice value="credits" onChange={onChange} currency="EUR" />);
    const link = await screen.findByRole("link", { name: "Try Once — €2.69" });
    expect(link.getAttribute("href")).toBe(
      "/pricing?returnTo=%2Fpost-viewer#one-time-pass",
    );
    expect(fetchMock).not.toHaveBeenCalled();
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("credits"));
  });

  it("renders the localized direct Pass checkout and payment methods on the home tool", async () => {
    mocks.useSession.mockReturnValue({ data: null });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const onChange = vi.fn();
    render(
      <PaymentMethodChoice
        value="credits"
        onChange={onChange}
        currency="EUR"
        directPassCheckout
      />,
    );

    expect(await screen.findByRole("button", { name: "Try Once — €2.69" })).toBeTruthy();
    expect(screen.getByRole("button", {
      name: "Try Once — €2.69: Apple Pay · Google Pay · Credit/Debit Cards",
    })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Try Once — €2.69" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("credits"));
  });

  it("generates an idempotency ID only when Pass is explicitly selected", () => {
    expect(createPassOperationId("credits")).toBeUndefined();
    expect(createPassOperationId("pass")).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });
});
