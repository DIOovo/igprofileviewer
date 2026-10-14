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
});
