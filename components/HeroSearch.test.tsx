// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HeroSearch from "./HeroSearch";

const mocks = vi.hoisted(() => ({ fetchProfile: vi.fn() }));

vi.mock("@/lib/client", () => ({ fetchProfile: mocks.fetchProfile }));
vi.mock("./TurnstileWidget", async () => {
  const React = await import("react");
  return {
    default: ({ onTokenChange, onUnavailable }: {
      onTokenChange: (token: string) => void;
      onUnavailable: () => void;
    }) => React.createElement("div", null,
      React.createElement("button", { onClick: () => onTokenChange("fresh-token") }, "Complete verification"),
      React.createElement("button", { onClick: onUnavailable }, "Script failed"),
    ),
  };
});

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  mocks.fetchProfile.mockReset();
});

// Keep the turnstile config request pending so initial-render state stays
// deterministic and no async state update fires after the test body.
function stubConfigPending() {
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
}

function stubConfigReady() {
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    json: async () => ({ siteKey: "site-key", verificationRequired: true }),
  })));
}

function enterUsernameAndSubmit() {
  fireEvent.change(screen.getByRole("textbox", { name: "Enter an Instagram username" }), {
    target: { value: "nasa" },
  });
  fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
}

describe("HeroSearch", () => {
  it("disables lookup and makes no API or Turnstile requests when paused", () => {
    stubConfigPending();
    const { container } = render(createElement(HeroSearch, { profileLookupEnabled: false }));
    const button = screen.getByRole("button", { name: "View Profile" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText(/Profile lookup is temporarily unavailable/)).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Enter an Instagram username" }), {
      target: { value: "nasa" },
    });
    fireEvent.click(button);
    fireEvent.submit(container.querySelector("form")!);
    expect(mocks.fetchProfile).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("renders an enabled View Profile button on first paint", () => {
    stubConfigPending();
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    const button = screen.getByRole("button", {
      name: "View Profile",
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(button.hasAttribute("disabled")).toBe(false);
  });

  it("does not show Loading verification text on first paint", () => {
    stubConfigPending();
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    expect(screen.queryByText("Loading verification...")).toBeNull();
  });

  it("keeps a standard form with a submit button", () => {
    stubConfigPending();
    const { container } = render(createElement(HeroSearch, { profileLookupEnabled: true }));
    const form = container.querySelector("form");
    expect(form).toBeTruthy();
    const submit = form!.querySelector('button[type="submit"]');
    expect(submit).toBeTruthy();
    expect(() => fireEvent.submit(form!)).not.toThrow();
  });

  it("starts a valid lookup while Turnstile config is still pending", async () => {
    stubConfigPending();
    mocks.fetchProfile.mockResolvedValue({ ok: false, error: { code: "NOT_FOUND" } });
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    enterUsernameAndSubmit();
    await waitFor(() => expect(mocks.fetchProfile).toHaveBeenCalledWith("nasa", "", false));
  });

  it("prompts for verification after the server requires it and consumes the token once", async () => {
    stubConfigReady();
    mocks.fetchProfile.mockResolvedValue({
      ok: false,
      error: { code: "BOT_VERIFICATION_REQUIRED" },
    });
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    enterUsernameAndSubmit();
    await screen.findByRole("button", { name: "Complete verification" });
    fireEvent.click(screen.getByRole("button", { name: "Complete verification" }));
    fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
    await waitFor(() => expect(mocks.fetchProfile).toHaveBeenCalledTimes(2));
    expect(mocks.fetchProfile).toHaveBeenNthCalledWith(2, "nasa", "fresh-token", false);
    await waitFor(() => expect(screen.getByRole("button", { name: "Complete verification" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
    expect(mocks.fetchProfile).toHaveBeenCalledTimes(2);
  });

  it("allows a bounded fallback request after the widget reports a script error", async () => {
    stubConfigReady();
    mocks.fetchProfile.mockResolvedValue({
      ok: false,
      error: { code: "BOT_VERIFICATION_REQUIRED" },
    });
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    enterUsernameAndSubmit();
    fireEvent.click(await screen.findByRole("button", { name: "Script failed" }));
    await screen.findByText(/Verification is unavailable/);
    expect((screen.getByRole("button", { name: "View Profile" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
    await waitFor(() => expect(mocks.fetchProfile).toHaveBeenNthCalledWith(2, "nasa", "", true));
  });
});
