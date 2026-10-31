// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HeroSearch from "./HeroSearch";

const mocks = vi.hoisted(() => ({ fetchProfile: vi.fn() }));
vi.mock("@/lib/client", () => ({ fetchProfile: mocks.fetchProfile }));
vi.mock("./PaymentMethodChoice", () => ({
  default: () => null,
  createPassOperationId: (method: string) => method === "pass"
    ? "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"
    : undefined,
  notifyEntitlementsChanged: () => undefined,
}));
vi.mock("@/lib/auth/client", () => ({
  authClient: { useSession: () => ({ data: null }) },
}));
vi.mock("./TurnstileWidget", async () => {
  const React = await import("react");
  return {
    default: ({ onTokenChange, onUnavailable }: {
      onTokenChange: (token: string) => void;
      onUnavailable: () => void;
    }) => React.createElement("div", null,
      React.createElement("button", { type: "button", onClick: () => onTokenChange("fresh-token") }, "Complete verification"),
      React.createElement("button", { type: "button", onClick: onUnavailable }, "Script failed"),
    ),
  };
});
vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    useTranslations: (ns: string) => getT(ns),
    useLocale: () => "en",
  };
});

beforeEach(() => vi.stubGlobal("requestAnimationFrame", vi.fn()));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  mocks.fetchProfile.mockReset();
});

function stubConfigPending() {
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
}
function stubConfigReady() {
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    json: async () => ({ siteKey: "site-key", verificationRequired: true }),
  })));
}
function enterUsername() {
  fireEvent.change(screen.getByRole("textbox", { name: "Enter an Instagram username" }), {
    target: { value: "nasa" },
  });
}

describe("HeroSearch", () => {
  it("does no config or profile work while lookup is paused", () => {
    stubConfigPending();
    render(createElement(HeroSearch, { profileLookupEnabled: false }));
    const button = screen.getByRole("button", { name: "View Profile" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText(/Profile lookup is temporarily unavailable/)).toBeTruthy();
    fireEvent.click(button);
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.fetchProfile).not.toHaveBeenCalled();
  });

  it("shows verification loading and disables submit until a token exists", async () => {
    stubConfigPending();
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    expect(screen.getByText("Loading verification...")).toBeTruthy();
    expect((screen.getByRole("button", { name: "View Profile" }) as HTMLButtonElement).disabled).toBe(true);
    enterUsername();
    fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
    expect(mocks.fetchProfile).not.toHaveBeenCalled();
  });

  it("requires verification before the first query and sends each token only once", async () => {
    stubConfigReady();
    mocks.fetchProfile.mockResolvedValue({ ok: false, error: { code: "NOT_FOUND", message: "Not found" } });
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    const complete = await screen.findByRole("button", { name: "Complete verification" });
    enterUsername();
    expect((screen.getByRole("button", { name: "View Profile" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(complete);
    expect((screen.getByRole("button", { name: "View Profile" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
    await waitFor(() => expect(mocks.fetchProfile).toHaveBeenCalledWith(
      "nasa", "fresh-token", "credits", "credits", undefined,
    ));
    await waitFor(() => expect((screen.getByRole("button", { name: "View Profile" }) as HTMLButtonElement).disabled).toBe(true));
    fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
    expect(mocks.fetchProfile).toHaveBeenCalledTimes(1);
  });

  it("renders the successful profile result in the browser without async server components", async () => {
    stubConfigReady();
    mocks.fetchProfile.mockResolvedValue({
      ok: true,
      profile: {
        username: "nasa", fullName: "NASA", bio: null, avatarUrl: null,
        followers: 100, following: 50, posts: 20, isVerified: true,
        recentPosts: [], recentPostsStatus: "empty",
        fetchedAt: "2026-10-28T00:00:00.000Z",
      },
    });
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    fireEvent.click(await screen.findByRole("button", { name: "Complete verification" }));
    enterUsername();
    fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
    expect(await screen.findByText("@nasa")).toBeTruthy();
    expect(screen.getByText("NASA")).toBeTruthy();
  });

  it("fails closed when the widget is unavailable and never calls the profile API", async () => {
    stubConfigReady();
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    fireEvent.click(await screen.findByRole("button", { name: "Script failed" }));
    expect(await screen.findByText("Verification is temporarily unavailable. Please try again shortly.")).toBeTruthy();
    const button = screen.getByRole("button", { name: "View Profile" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    enterUsername();
    fireEvent.click(button);
    expect(mocks.fetchProfile).not.toHaveBeenCalled();
  });
});
