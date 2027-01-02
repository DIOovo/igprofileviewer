// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HeroSearch from "./HeroSearch";
import PlausibleClickTracker from "./PlausibleClickTracker";
import { saveProfileLookupIntent } from "@/lib/auth/profile-lookup-intent";
import { TRACKING_EVENTS } from "@/lib/tracking";

const mocks = vi.hoisted(() => ({ fetchProfile: vi.fn(), fetchProfilePreview: vi.fn(), push: vi.fn(), session: vi.fn(), offer: vi.fn(), locale: "en" }));
vi.mock("./useChatgptOffer", () => ({ useChatgptOffer: mocks.offer, ChatgptOfferNotice: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/lib/client", () => ({ fetchProfile: mocks.fetchProfile, fetchProfilePreview: mocks.fetchProfilePreview }));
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
  mocks.fetchProfilePreview.mockResolvedValue({ ok: false, error: { code: "AUTH_REQUIRED" } });
  mocks.push.mockReset();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  window.plausible = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  mocks.fetchProfile.mockReset();
  mocks.fetchProfilePreview.mockReset();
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

async function submitVerifiedLookup() {
  enterUsername();
  fireEvent.click(await screen.findByRole("button", { name: "Complete verification" }));
  fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
}

describe("HeroSearch", () => {
  it("carries the homepage username into the monitoring application and submits it with the email", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 401 })
      .mockResolvedValueOnce({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetch);
    render(createElement(HeroSearch, { profileLookupEnabled: false, monitorWaitlistEnabled: true }));

    enterUsername();
    fireEvent.click(screen.getByRole("button", { name: "Monitor" }));
    const input = await screen.findByRole<HTMLInputElement>("textbox", { name: "Public Instagram username" });
    expect(input.value).toBe("nasa");
    fireEvent.change(screen.getByRole("textbox", { name: "Email address" }), {
      target: { value: "pilot@example.test" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Submit application" }));

    await screen.findByText(/Application received/);
    expect(fetch).toHaveBeenLastCalledWith("/api/profile-monitor/waitlist", expect.objectContaining({
      body: JSON.stringify({ username: "nasa", email: "pilot@example.test", consent: true, locale: "en" }),
    }));
  });

  it("asks for a public Instagram username before submitting the monitoring application", async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: false, status: 401 });
    vi.stubGlobal("fetch", fetch);
    render(createElement(HeroSearch, { profileLookupEnabled: false, monitorWaitlistEnabled: true }));

    fireEvent.click(screen.getByRole("button", { name: "Monitor" }));
    const input = await screen.findByRole<HTMLInputElement>("textbox", { name: "Public Instagram username" });
    expect(input.required).toBe(true);
    expect(input.value).toBe("");
    expect(input.form).not.toBeNull();
    fireEvent.submit(input.form!);

    expect(screen.getByRole("alert").textContent).toBe("Enter a valid Instagram username.");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("shows the localized Pricing link after the free-plan note and tracks the click", () => {
    mocks.locale = "de";
    stubConfigPending();
    render(
      <>
        <HeroSearch profileLookupEnabled />
        <PlausibleClickTracker />
      </>,
    );

    const note = screen.getByText("Free plan · 1 lookup per tool per day");
    const link = screen.getByRole("link", { name: "See pricing →" });
    expect(note.nextElementSibling).toBe(link);
    expect(link.getAttribute("href")).toBe("/de/pricing");
    expect(screen.queryByRole("button", { name: "Credits" })).toBeNull();

    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(window.plausible).toHaveBeenCalledExactlyOnceWith(TRACKING_EVENTS.uiClick, {
      props: expect.objectContaining({ target: "pricing_teaser_click", section: "home_hero" }),
    });
  });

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

  it("renders a guest cache hit without sign-in or a live lookup", async () => {
    mocks.session.mockReturnValue({ data: null, isPending: false });
    mocks.fetchProfilePreview.mockResolvedValue({
      ok: true,
      profile: {
        username: "nasa", fullName: "NASA", bio: null, avatarUrl: null,
        followers: 100, following: 50, posts: 20, isVerified: true,
        recentPosts: [], recentPostsStatus: "unavailable", fetchedAt: "2026-10-28T00:00:00.000Z",
      },
    });
    stubConfigReady();
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    await submitVerifiedLookup();
    expect(await screen.findByText("Cached profile preview")).toBeTruthy();
    expect(screen.getByText("@nasa")).toBeTruthy();
    expect(mocks.fetchProfilePreview).toHaveBeenCalledExactlyOnceWith("nasa", "fresh-token");
    expect(mocks.fetchProfile).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sessionStorage.getItem("profile-lookup-intent")).toBeNull();
  });

  it("opens inline sign-in on request after a cache miss and retains the guest lookup", async () => {
    mocks.session.mockReturnValue({ data: null, isPending: false });
    stubConfigReady();
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    await submitVerifiedLookup();
    expect(await screen.findByText(/No cached preview is available/)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    const button = screen.getByRole("button", { name: /^Sign in$/i });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(screen.getByRole("dialog", { name: "Continue your lookup for @nasa" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Email me a code" })).toBeTruthy();
    const emailInput = screen.getByRole("textbox", { name: "Email address" });
    expect(window.plausible).not.toHaveBeenCalledWith(TRACKING_EVENTS.profileSignInEmailStarted, expect.anything());
    fireEvent.change(emailInput, { target: { value: "p" } });
    fireEvent.change(emailInput, { target: { value: "private@example.com" } });
    expect(vi.mocked(window.plausible!).mock.calls.filter(([event]) => event === TRACKING_EVENTS.profileSignInEmailStarted)).toHaveLength(1);
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.fetchProfile).not.toHaveBeenCalled();
    expect(mocks.fetchProfilePreview).toHaveBeenCalledExactlyOnceWith("nasa", "fresh-token");
    expect(sessionStorage.getItem("profile-lookup-intent")).toContain("nasa");
    expect(JSON.stringify(vi.mocked(window.plausible!).mock.calls)).not.toMatch(/nasa|private@example\.com/);
    expect(window.plausible).toHaveBeenCalledWith(TRACKING_EVENTS.profileLoginRequired, {
      props: { tool: "profile", source: "home", signed_in: false, billing_mode: "free" },
    });
    expect(window.plausible).toHaveBeenCalledWith(TRACKING_EVENTS.profileSignInShown, {
      props: { locale: "en", tool: "profile", source: "home" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Back to search" }));
    expect(window.plausible).toHaveBeenCalledWith(TRACKING_EVENTS.profileSignInDismissed, {
      props: { locale: "en", tool: "profile", source: "home" },
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sessionStorage.getItem("profile-lookup-intent")).toBeNull();
    expect((screen.getByRole("textbox", { name: "Enter an Instagram username" }) as HTMLInputElement).value).toBe("nasa");
  });

  it("shows the next reset and lets users with credits explicitly retry after fresh verification", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => ({
      ok: true,
      json: () => Promise.resolve(url === "/api/account/balance"
        ? { creditsRemaining: 2, passesRemaining: 0 }
        : { siteKey: "site-key", verificationRequired: true }),
    })));
    mocks.fetchProfile
      .mockResolvedValueOnce({ ok: false, error: {
        code: "FREE_VIEWER_DAILY_LIMIT_REACHED", message: "limit", freeResetsAt: "2026-12-04T00:00:00Z",
      } })
      .mockResolvedValueOnce({ ok: false, error: { code: "NOT_FOUND", message: "not found" } });
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    fireEvent.click(await screen.findByText("Complete verification"));
    enterUsername();
    fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
    expect(await screen.findByText(/Free lookups reset on/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Close" }));
    const useCredit = await screen.findByRole("button", { name: "Use 1 Credit to continue" }) as HTMLButtonElement;
    expect(useCredit.disabled).toBe(true);
    fireEvent.click(screen.getByText("Complete verification"));
    fireEvent.click(useCredit);
    await waitFor(() => expect(mocks.fetchProfile).toHaveBeenLastCalledWith("nasa", "fresh-token", "credits", "credits", undefined));
    expect(mocks.fetchProfile).toHaveBeenCalledTimes(2);
  });

  it("shows and records the Pricing link when an account reaches its quota", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => ({
      ok: true,
      json: () => Promise.resolve(url === "/api/account/balance"
        ? { creditsRemaining: 0, passesRemaining: 0 }
        : { siteKey: "site-key", verificationRequired: true }),
    })));
    mocks.fetchProfile.mockResolvedValue({ ok: false, error: { code: "FREE_VIEWER_DAILY_LIMIT_REACHED", message: "limit" } });
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    fireEvent.click(await screen.findByText("Complete verification"));
    enterUsername();
    fireEvent.click(screen.getByRole("button", { name: "View Profile" }));
    fireEvent.click(await screen.findByRole("button", { name: "Close" }));
    const upgrade = await screen.findByRole("link", { name: "Upgrade to continue" });
    expect(upgrade.getAttribute("href")).toBe("/pricing");
    upgrade.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(upgrade);
    expect(window.plausible).toHaveBeenCalledWith(TRACKING_EVENTS.quotaUpgradeClicked, {
      props: { tool: "profile", error_code: "FREE_VIEWER_DAILY_LIMIT_REACHED", locale: "en" },
    });
    expect(screen.queryByRole("button", { name: "Use 1 Credit to continue" })).toBeNull();
  });

  it("rejects an invalid anonymous username before login or tracking a submit", () => {
    mocks.session.mockReturnValue({ data: null, isPending: false });
    stubConfigPending();
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "bad/name" } });
    fireEvent.submit(document.getElementById("search")!);
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.fetchProfile).not.toHaveBeenCalled();
    expect(mocks.fetchProfilePreview).not.toHaveBeenCalled();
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

  it.each(["en", "de", "fr", "pt-br", "es"])("preserves %s on login, restores once, and never auto-queries", async (locale) => {
    mocks.locale = locale;
    const home = locale === "en" ? "/" : `/${locale}`;
    mocks.session.mockReturnValue({ data: null, isPending: false });
    stubConfigReady();
    const anonymous = render(createElement(HeroSearch, { profileLookupEnabled: true }));
    await submitVerifiedLookup();
    fireEvent.click(await screen.findByRole("button", { name: /^Sign in$/i }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(JSON.parse(sessionStorage.getItem("profile-lookup-intent") ?? "{}")).toMatchObject({ locale, username: "nasa" });
    expect(mocks.push).not.toHaveBeenCalled();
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

  it("keeps the user on the form when storage is unavailable", async () => {
    mocks.session.mockReturnValue({ data: null, isPending: false });
    stubConfigReady();
    const storage = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    render(createElement(HeroSearch, { profileLookupEnabled: true }));
    await submitVerifiedLookup();
    fireEvent.click(await screen.findByRole("button", { name: /^Sign in$/i }));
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

it("offers only a cache preview to a Chrome visitor after the network allowance is used", async () => {
  mocks.offer.mockReturnValue({ eligible: true, remaining: 0, source: "chrome" });
  mocks.session.mockReturnValue({ data: null, isPending: false });
  stubConfigReady();
  render(createElement(HeroSearch, { profileLookupEnabled: true }));
  await submitVerifiedLookup();
  fireEvent.click(await screen.findByRole("button", { name: /^Sign in$/i }));
  expect(await screen.findByRole("dialog")).toBeTruthy();
  expect(mocks.fetchProfile).not.toHaveBeenCalled();
});
