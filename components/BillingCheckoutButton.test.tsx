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
  delete (window as { plausible?: unknown }).plausible;
});

describe("BillingCheckoutButton", () => {
  it("allows returning from checkout via BFCache without generating a new retry intent", async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ checkoutUrl: "https://checkout.example/session" }))));
    vi.stubGlobal("fetch", fetchMock);
    window.plausible = vi.fn();
    render(<BillingCheckoutButton sku="credits_1000" label="Buy" />);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(window.location.assign).toHaveBeenCalledTimes(1));
    const event = new Event("pageshow");
    Object.defineProperty(event, "persisted", { value: true });
    fireEvent(window, event);
    fireEvent.click(screen.getByRole("button", { name: "Buy" }));
    await waitFor(() => expect(window.location.assign).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).intentId).toBe(JSON.parse(fetchMock.mock.calls[1][1].body).intentId);
    expect(vi.mocked(window.plausible!).mock.calls.filter(c => c[0] === "Checkout: Opened")).toHaveLength(1);
  });

  it("retries a timed-out request with the same intent and ignores responses after leaving", async () => {
    let resolve!: (r: Response) => void;
    const fetchMock = vi.fn().mockRejectedValueOnce(new DOMException("Timed out", "TimeoutError"))
      .mockImplementationOnce(() => new Promise<Response>(r => { resolve = r; }));
    vi.stubGlobal("fetch", fetchMock);
    const view = render(<BillingCheckoutButton sku="credits_2500" currency="EUR" label="Buy pack" />);
    fireEvent.click(screen.getByRole("button"));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button"));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).intentId).toBe(JSON.parse(fetchMock.mock.calls[1][1].body).intentId);
    view.unmount();
    resolve(new Response(null, { status: 401 }));
    await new Promise(r => setTimeout(r, 0));
    expect(sessionStorage.getItem("scaninsta:pass-checkout-intent")).toBeNull();
    expect(window.location.assign).not.toHaveBeenCalled();
  });

  it("blocks concurrent clicks and preserves a subscription purchase through login", async () => {
    let resolve!: (value: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>(r => { resolve = r; }));
    vi.stubGlobal("fetch", fetchMock);
    window.plausible = vi.fn();
    render(<BillingCheckoutButton sku="pro_yearly" currency="EUR" label="Get Pro" />);
    const button = screen.getByRole("button", { name: "Get Pro" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button").getAttribute("aria-busy")).toBe("true");
    resolve(new Response(null, { status: 401 }));
    await waitFor(() => expect(window.location.assign).toHaveBeenCalled());
    expect(JSON.parse(sessionStorage.getItem("scaninsta:pass-checkout-intent")!))
      .toMatchObject({ sku: "pro_yearly", currency: "EUR", intentId: INTENT_ID });
    expect(window.plausible).toHaveBeenCalledTimes(2);
  });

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
    expect(firstBody).toEqual({ sku: "credits_1000", intentId: INTENT_ID, locale: "en" });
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

  it("uses the same Pass checkout flow and sends each analytics event once from the payment methods row", async () => {
    const plausibleMock = vi.fn();
    window.plausible = plausibleMock;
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
    render(<BillingCheckoutButton
      sku="pass_1"
      currency="EUR"
      label="Buy One-Time Pass"
      paymentMethodsLabel="Apple Pay · Google Pay · Credit/Debit Cards"
    />);

    fireEvent.click(screen.getByRole("button", {
      name: "Buy One-Time Pass: Apple Pay · Google Pay · Credit/Debit Cards",
    }));

    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith(
      "https://pay.waffo.ai/pass",
    ));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(plausibleMock).toHaveBeenCalledTimes(2);
    expect(plausibleMock.mock.calls.map(([event]) => event)).toEqual([
      "Pricing: Click",
      "Checkout: Opened",
    ]);
  });

  it("uses the same login-and-resume flow from the payment methods row", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input) === "/api/account/balance") return new Response(null, { status: 401 });
      return new Response(JSON.stringify({ error: { code: "AUTH_REQUIRED" } }), {
        status: 401,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<BillingCheckoutButton
      sku="pass_1"
      currency="USD"
      label="Buy One-Time Pass"
      paymentMethodsLabel="Apple Pay · Google Pay · Credit/Debit Cards"
    />);

    fireEvent.click(screen.getByRole("button", {
      name: "Buy One-Time Pass: Apple Pay · Google Pay · Credit/Debit Cards",
    }));

    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith(
      "/auth/sign-in?returnTo=%2Fbilling%2Fcheckout%2Fresume",
    ));
    expect(JSON.parse(sessionStorage.getItem("scaninsta:pass-checkout-intent") ?? "null"))
      .toMatchObject({ sku: "pass_1", currency: "USD", intentId: INTENT_ID });
  });

  it("sends Pricing: Click then Checkout: Opened with locale/plan/billing/currency/source", async () => {
    const plausibleMock = vi.fn();
    window.plausible = plausibleMock;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ checkoutUrl: "https://pay.waffo.ai/x" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<BillingCheckoutButton sku="pro_yearly" currency="EUR" label="Get Pro" />);

    fireEvent.click(screen.getByRole("button", { name: "Get Pro" }));
    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith("https://pay.waffo.ai/x"));

    expect(plausibleMock).toHaveBeenCalledTimes(2);
    expect(plausibleMock.mock.calls[0]).toEqual([
      "Pricing: Click",
      { props: { locale: "en", plan: "pro", billing: "yearly", currency: "EUR", source: "pricing" } },
    ]);
    expect(plausibleMock.mock.calls[1]).toEqual([
      "Checkout: Opened",
      { props: { locale: "en", plan: "pro", billing: "yearly", currency: "EUR" } },
    ]);
  });

  it("sends Checkout: Login Required before redirecting an unauthenticated buyer", async () => {
    const plausibleMock = vi.fn();
    window.plausible = plausibleMock;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: vi.fn().mockResolvedValue({ error: { code: "AUTH_REQUIRED" } }),
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<BillingCheckoutButton sku="team_monthly" currency="USD" label="Get Team" />);

    fireEvent.click(screen.getByRole("button", { name: "Get Team" }));
    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith("/auth/sign-in?returnTo=%2Fbilling%2Fcheckout%2Fresume"));

    expect(plausibleMock.mock.calls[0]).toEqual([
      "Pricing: Click",
      { props: { locale: "en", plan: "team", billing: "monthly", currency: "USD", source: "pricing" } },
    ]);
    expect(plausibleMock.mock.calls[1]).toEqual([
      "Checkout: Login Required",
      { props: { locale: "en", plan: "team", billing: "monthly", currency: "USD" } },
    ]);
  });

  it("sends Checkout: Failed with an error_category when the provider fails", async () => {
    const plausibleMock = vi.fn();
    window.plausible = plausibleMock;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: vi.fn().mockResolvedValue({ error: { code: "CHECKOUT_CREATE_FAILED" } }),
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<BillingCheckoutButton sku="credits_1000" currency="USD" label="Buy credits" />);

    fireEvent.click(screen.getByRole("button", { name: "Buy credits" }));
    await waitFor(() => expect(plausibleMock).toHaveBeenCalledWith(
      "Checkout: Failed",
      expect.objectContaining({ props: expect.objectContaining({ error_category: "provider_error" }) }),
    ));
  });
});
