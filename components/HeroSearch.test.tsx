// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HeroSearch from "./HeroSearch";
import { saveProfileLookupIntent } from "@/lib/auth/profile-lookup-intent";
import { TRACKING_EVENTS } from "@/lib/tracking";

const mocks = vi.hoisted(() => ({ fetchProfile: vi.fn(), push: vi.fn(), session: vi.fn(), offer: vi.fn(), locale: "en" }));
vi.mock("./useChatgptOffer", () => ({ useChatgptOffer: mocks.offer, ChatgptOfferNotice: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/lib/client", () => ({ fetchProfile: mocks.fetchProfile }));
vi.mock("./PaymentMethodChoice", () => ({
  default: () => null,
  createPassOperationId: (method: string) => method === "pass"
    ? "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"
    : undefined,
  notifyEntitlementsChanged: () => undefined,
}));
vi.mock("@/lib/auth/client", () => ({
  authClient: { useSession: mocks.session },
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
    useLocale: () => mocks.locale,
  };
});

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn());
  mocks.session.mockReturnValue({ data: { user: { id: "not-tracked" } }, isPending: false });
  mocks.locale = "en";
  mocks.offer.mockReturnValue({ eligible: false, remaining: 0 });
  mocks.push.mockReset();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  window.plausible = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  mocks.fetchProfile.mockReset();
  delete window.plausible;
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
      "nasa", "fresh-token", "free", "credits", undefined,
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
    expect(window.plausible).toHaveBeenCalledWith(TRACKING_EVENTS.profileSuccess, {
      props: { tool: "profile", source: "home", signed_in: true, billing_mode: "free" },
    });
    expect(vi.mocked(window.plausible!).mock.calls.filter(([event]) => event === TRACKING_EVENTS.profileSuccess)).toHaveLength(1);
    expect(JSON.stringify(vi.mocked(window.plausible!).mock.calls)).not.toMatch(/nasa|not-tracked|fresh-token/);
  });

  it("sends an anonymous valid submit to login once, without verification or a profile request", () => {
    mocks.session.mockReturnValue({ data: null, isPending: false });
    stubConfigPending();
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    enterUsername();
    const button = screen.getByRole("button", { name: "View Profile" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith("/auth/sign-in?returnTo=%2F%23search");
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.fetchProfile).not.toHaveBeenCalled();
    expect(screen.queryByText("Complete verification")).toBeNull();
    expect(sessionStorage.getItem("profile-lookup-intent")).toContain("nasa");
    expect(JSON.stringify(vi.mocked(window.plausible!).mock.calls)).not.toContain("nasa");
    expect(window.plausible).toHaveBeenCalledWith(TRACKING_EVENTS.profileLoginRequired, {
      props: { tool: "profile", source: "home", signed_in: false, billing_mode: "free" },
    });
  });

  it("rejects an invalid anonymous username before login or tracking a submit", () => {
    mocks.session.mockReturnValue({ data: null, isPending: false });
    stubConfigPending();
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "bad/name" } });
    fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
    expect(mocks.push).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.fetchProfile).not.toHaveBeenCalled();
    expect(window.plausible).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("waits for the session and never mistakes pending auth for anonymous", async () => {
    mocks.session.mockReturnValue({ data: null, isPending: true });
    stubConfigReady();
    const { rerender } = render(createElement(HeroSearch, { profileLookupEnabled: true }));
    enterUsername();
    fireEvent.submit(document.getElementById("search")!);
    expect(mocks.push).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    mocks.session.mockReturnValue({ data: { user: {} }, isPending: false });
    rerender(createElement(HeroSearch, { profileLookupEnabled: true }));
    expect(await screen.findByText("Complete verification")).toBeTruthy();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it.each(["en", "de", "fr", "pt-br", "es"])("preserves %s on login, restores once, and never auto-queries", (locale) => {
    mocks.locale = locale;
    const home = locale === "en" ? "/" : `/${locale}`;
    const signIn = locale === "en" ? "/auth/sign-in" : `/${locale}/auth/sign-in`;
    mocks.session.mockReturnValue({ data: null, isPending: false });
    stubConfigPending();
    const anonymous = render(createElement(HeroSearch, { profileLookupEnabled: true }));
    enterUsername();
    fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
    expect(mocks.push).toHaveBeenCalledWith(`${signIn}?returnTo=${encodeURIComponent(`${home}#search`)}`);
    anonymous.unmount();
    mocks.session.mockReturnValue({ data: { user: {} }, isPending: false });
    window.history.replaceState(null, "", `${home}#search`);
    const restored = render(createElement(StrictMode, null, createElement(HeroSearch, { profileLookupEnabled: true })));
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("nasa");
    expect(screen.getByText(/Your username is ready/)).toBeTruthy();
    expect(mocks.fetchProfile).not.toHaveBeenCalled();
    expect(vi.mocked(window.plausible!).mock.calls.filter(([event]) => event === TRACKING_EVENTS.profileLoginReturn)).toHaveLength(1);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "new.target" } });
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("new.target");
    restored.unmount();
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("");
    expect(vi.mocked(window.plausible!).mock.calls.filter(([event]) => event === TRACKING_EVENTS.profileLoginReturn)).toHaveLength(1);
  });

  it("keeps the user on the form when storage is unavailable", () => {
    mocks.session.mockReturnValue({ data: null, isPending: false });
    stubConfigPending();
    const storage = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    enterUsername();
    fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
    expect(screen.getByText(/couldn't save your lookup/)).toBeTruthy();
    expect(mocks.push).not.toHaveBeenCalled();
    storage.mockRestore();
  });

  it.each(["UPSTREAM_TIMEOUT", "AUTH_REQUIRED", "BOT_VERIFICATION_REQUIRED", "FREE_VIEWER_DAILY_LIMIT_REACHED", "FREE_VIEWER_BUDGET_REACHED", "private data from upstream"])(
    "tracks a safe failure and only quota errors branch to the free-limit event: %s",
    async (code) => {
      stubConfigReady();
      mocks.fetchProfile.mockResolvedValue({ ok: false, error: { code, message: "private data" } });
      render(createElement(HeroSearch, { profileLookupEnabled: true }));
      fireEvent.click(await screen.findByText("Complete verification"));
      enterUsername();
      fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
      fireEvent.submit(document.getElementById("search")!);
      await waitFor(() => expect(window.plausible).toHaveBeenCalledWith(TRACKING_EVENTS.profileFailed, {
        props: { tool: "profile", source: "home", signed_in: true, billing_mode: "free", error_code: code.includes("private") ? "INTERNAL" : code },
      }));
      expect(mocks.fetchProfile).toHaveBeenCalledTimes(1);
      const events = vi.mocked(window.plausible!).mock.calls.map(([event]) => event);
      expect(events.filter((event) => event === TRACKING_EVENTS.profileFailed)).toHaveLength(1);
      expect(events.filter((event) => event === TRACKING_EVENTS.profileFreeLimitReached)).toHaveLength(code.startsWith("FREE_VIEWER_") ? 1 : 0);
      expect(JSON.stringify(vi.mocked(window.plausible!).mock.calls)).not.toMatch(/nasa|private data/);
    },
  );

  it("tracks network failure once, consumes the token and requires a fresh token to retry", async () => {
    stubConfigReady();
    mocks.fetchProfile.mockRejectedValue(new Error("sensitive network message"));
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    fireEvent.click(await screen.findByText("Complete verification"));
    enterUsername();
    fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
    await waitFor(() => expect(window.plausible).toHaveBeenCalledWith(TRACKING_EVENTS.profileFailed, {
      props: { tool: "profile", source: "home", signed_in: true, billing_mode: "free", error_code: "NETWORK" },
    }));
    fireEvent.submit(document.getElementById("search")!);
    expect(mocks.fetchProfile).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(vi.mocked(window.plausible!).mock.calls)).not.toContain("sensitive");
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


it("lets an enrolled ChatGPT visitor query without logging in, including pending auth", async () => {
  mocks.offer.mockReturnValue({ eligible: true, remaining: 3 });
  mocks.session.mockReturnValue({ data: null, isPending: true });
  stubConfigReady();
  mocks.fetchProfile.mockResolvedValue({ ok: false, error: { code: "PRIVATE", message: "private" } });
  render(createElement(HeroSearch, { profileLookupEnabled: true }));
  await waitFor(() => expect(screen.getByText("Complete verification")).toBeTruthy());
  fireEvent.click(screen.getByText("Complete verification"));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "nasa" } });
  fireEvent.submit(document.getElementById("search")!);
  await waitFor(() => expect(mocks.fetchProfile).toHaveBeenCalledWith("nasa", "fresh-token", "free", "credits", undefined));
  expect(mocks.push).not.toHaveBeenCalled();
});
