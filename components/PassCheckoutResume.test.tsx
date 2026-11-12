// @vitest-environment jsdom

import { StrictMode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return { useTranslations: (ns: string) => getT(ns), useLocale: () => "en" };
});

import PassCheckoutResume from "./PassCheckoutResume";

const INTENT_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

beforeEach(() => {
  sessionStorage.clear();
  Object.defineProperty(window, "location", {
    value: { assign: vi.fn() },
    writable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PassCheckoutResume", () => {
  it("does not navigate for a late response after leaving, including Strict Mode", async () => {
    sessionStorage.setItem("scaninsta:pass-checkout-intent", JSON.stringify({
      version: 1, sku: "plus_monthly", currency: "USD", intentId: INTENT_ID,
      returnTo: "/", createdAt: Date.now(),
    }));
    let resolve!: (r: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>(r => { resolve = r; }));
    vi.stubGlobal("fetch", fetchMock);
    const view = render(<StrictMode><PassCheckoutResume /></StrictMode>);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sessionStorage.getItem("scaninsta:pass-checkout-intent")).toBeNull();
    view.unmount();
    resolve(new Response(JSON.stringify({ checkoutUrl: "https://checkout.example/late" })));
    await new Promise(r => setTimeout(r, 0));
    expect(window.location.assign).not.toHaveBeenCalled();
  });

  it("resumes a credit pack once, keeps locale/currency and records checkout opened once", async () => {
    sessionStorage.setItem("scaninsta:pass-checkout-intent", JSON.stringify({
      version: 1, sku: "credits_2500", currency: "EUR", intentId: INTENT_ID,
      returnTo: "//evil.example", createdAt: Date.now(),
    }));
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ checkoutUrl: "https://checkout.example/pack" })));
    vi.stubGlobal("fetch", fetchMock);
    window.plausible = vi.fn();
    const rendered = render(<PassCheckoutResume />);
    await waitFor(() => expect(window.location.assign).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ sku: "credits_2500", currency: "EUR", locale: "en", returnTo: "/" });
    expect(window.plausible).toHaveBeenCalledWith("Checkout: Opened", expect.anything());
    rendered.unmount();
    render(<PassCheckoutResume />);
    await screen.findByText(/expired or was already used/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    delete window.plausible;
  });

  it("consumes a saved intent once and continues to Waffo", async () => {
    sessionStorage.setItem("scaninsta:pass-checkout-intent", JSON.stringify({
      version: 1,
      sku: "pass_1",
      currency: "EUR",
      intentId: INTENT_ID,
      returnTo: "/post-viewer",
      createdAt: Date.now(),
    }));
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input) === "/api/account/balance") {
        return new Response(JSON.stringify({ passesRemaining: 1 }), { status: 200 });
      }
      return new Response(JSON.stringify({ checkoutUrl: "https://pay.waffo.ai/pass" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<PassCheckoutResume />);

    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith(
      "https://pay.waffo.ai/pass",
    ));
    expect(sessionStorage.getItem("scaninsta:pass-checkout-intent")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const checkoutBody = JSON.parse(fetchMock.mock.calls[1][1]?.body as string);
    expect(checkoutBody).toEqual({
      sku: "pass_1",
      locale: "en",
      intentId: INTENT_ID,
      currency: "EUR",
      returnTo: "/post-viewer",
    });
  });

  it("does not start checkout without a current saved intent", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<PassCheckoutResume />);
    expect(await screen.findByText(/expired or was already used/i)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(window.location.assign).not.toHaveBeenCalled();
  });

  it("does not redirect back to sign-in or retry when resumed checkout is unauthorized", async () => {
    sessionStorage.setItem("scaninsta:pass-checkout-intent", JSON.stringify({
      version: 1,
      sku: "pass_1",
      currency: "USD",
      intentId: INTENT_ID,
      returnTo: "/",
      createdAt: Date.now(),
    }));
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => (
      String(input) === "/api/account/balance"
        ? new Response(null, { status: 401 })
        : new Response(JSON.stringify({ error: { code: "AUTH_REQUIRED" } }), { status: 401 })
    ));
    vi.stubGlobal("fetch", fetchMock);
    render(<PassCheckoutResume />);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(window.location.assign).not.toHaveBeenCalled();
  });
});
