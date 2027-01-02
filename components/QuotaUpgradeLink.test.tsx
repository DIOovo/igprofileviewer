// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import type { Currency } from "@/lib/currency";
import type { PaidViewerTool } from "@/lib/entitlements/viewer-costs";
import QuotaUpgradeLink from "./QuotaUpgradeLink";

function renderOffer(tool: PaidViewerTool = "profile", code = "FREE_VIEWER_DAILY_LIMIT_REACHED", currency: Currency = "USD") {
  return render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <QuotaUpgradeLink tool={tool} code={code} currency={currency} />
    </NextIntlClientProvider>,
  );
}

const show = HTMLDialogElement.prototype.showModal;
const close = HTMLDialogElement.prototype.close;

beforeEach(() => {
  sessionStorage.clear();
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  HTMLDialogElement.prototype.showModal = show;
  HTMLDialogElement.prototype.close = close;
});

describe("paid offer at the free lookup limit", () => {
  it.each([
    ["profile", "$19 for up to 2,500 profile lookups"],
    ["post", "$19 for up to 2,500 post lookups"],
    ["highlights", "$19 for up to 2,500 Highlights lookups"],
    ["story", "$19 for up to 500 Story lookups"],
    ["comment", "$19 for up to 500 comment pages"],
  ] as const)("shows the best-value one-time pack with the correct count for %s", (tool, quote) => {
    renderOffer(tool);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(quote)).toBeTruthy();
    expect(within(dialog).getByText(/One-time purchase · Valid for 12 months/)).toBeTruthy();
  });

  it("distinguishes the site budget from a personal quota and uses the active currency", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({}, { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    renderOffer("comment", "FREE_COMMENT_BUDGET_REACHED", "EUR");
    const dialog = screen.getByRole("dialog", { name: "Today’s free lookup limit has been reached" });
    expect(within(dialog).getByText("€17.00 for up to 500 comment pages")).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Buy credit pack for €17.00" }));
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ sku: "credits_2500", currency: "EUR" });
  });

  it("lets a visitor dismiss the offer without removing the existing pricing link", () => {
    const view = renderOffer();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("link", { name: "Upgrade to continue" }).getAttribute("href")).toBe("/pricing");
    view.unmount();
    renderOffer();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not interrupt paid-plan quota errors with a free-limit dialog", () => {
    renderOffer("profile", "MONTHLY_CREDIT_LIMIT_REACHED");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
