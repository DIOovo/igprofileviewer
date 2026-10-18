// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    useTranslations: (ns: string) => getT(ns),
    useLocale: () => "en",
  };
});

import BillingCheckoutButton from "./BillingCheckoutButton";

const INTENT_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

beforeEach(() => {
  vi.stubGlobal("crypto", { randomUUID: vi.fn(() => INTENT_ID) });
  sessionStorage.clear();
  Object.defineProperty(window, "location", {
    value: { assign: vi.fn(), pathname: "/post-viewer" },
    writable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("BillingCheckoutButton", () => {
  it("reuses its purchase intent when a failed network request is retried", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: vi.fn().mockResolvedValue({ error: { code: "CHECKOUT_CREATE_FAILED" } }),
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<BillingCheckoutButton sku="credits_1000" label="Buy credits" />);

    fireEvent.click(screen.getByRole("button", { name: "Buy credits" }));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Buy credits" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    const firstBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(firstBody).toEqual({ sku: "credits_1000", intentId: INTENT_ID });
    expect(secondBody).toEqual(firstBody);
    expect(crypto.randomUUID).toHaveBeenCalledTimes(1);
  });

  it("saves an unauthenticated Pass purchase and signs in through the localized resume route", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input) === "/api/account/balance") return new Response(null, { status: 401 });
      return new Response(JSON.stringify({ error: { code: "AUTH_REQUIRED" } }), {
        status: 401,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<BillingCheckoutButton sku="pass_1" currency="EUR" label="Buy One-Time Pass" />);

    fireEvent.click(screen.getByRole("button", { name: "Buy One-Time Pass" }));

    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith(
      "/auth/sign-in?returnTo=%2Fbilling%2Fcheckout%2Fresume",
    ));
    expect(JSON.parse(sessionStorage.getItem("scaninsta:pass-checkout-intent") ?? "null"))
      .toMatchObject({
        version: 1,
        sku: "pass_1",
        currency: "EUR",
        intentId: INTENT_ID,
        returnTo: "/post-viewer",
      });
  });

  it("sends an authenticated Pass buyer directly to Waffo and records the balance baseline", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input) === "/api/account/balance") {
        return new Response(JSON.stringify({ passesRemaining: 2 }), { status: 200 });
      }
      return new Response(JSON.stringify({ checkoutUrl: "https://pay.waffo.ai/pass" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<BillingCheckoutButton
      sku="pass_1"
      currency="USD"
      returnTo="/highlights-viewer"
      label="Buy One-Time Pass"
    />);

    fireEvent.click(screen.getByRole("button", { name: "Buy One-Time Pass" }));

    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith(
      "https://pay.waffo.ai/pass",
    ));
    const checkoutBody = JSON.parse(fetchMock.mock.calls[1][1]?.body as string);
    expect(checkoutBody).toMatchObject({
      sku: "pass_1",
      currency: "USD",
      returnTo: "/highlights-viewer",
    });
    expect(JSON.parse(sessionStorage.getItem("scaninsta:pass-checkout-confirmation") ?? "null"))
      .toMatchObject({ intentId: INTENT_ID, passesBefore: 2, returnTo: "/highlights-viewer" });
  });
});
