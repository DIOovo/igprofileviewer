import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  createDatabase: vi.fn(),
  ensureAppUser: vi.fn(),
  getAccountOverview: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.createDatabase }));
vi.mock("@/lib/db/entitlements", () => ({
  ensureAppUser: mocks.ensureAppUser,
  getAccountOverview: mocks.getAccountOverview,
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next-intl/server", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return { getTranslations: (ns: string) => Promise.resolve(getT(ns)) };
});
vi.mock("@/lib/currency-server", () => ({ resolveCurrency: () => Promise.resolve("USD") }));
vi.mock("@/components/BillingCheckoutButton", () => ({
  default: ({ label }: { label: string }) => <button type="button">{label}</button>,
}));

import AccountPage from "./page";

const db = { query: vi.fn() };
const englishPageProps = { params: Promise.resolve({ locale: "en" }) };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentUser.mockResolvedValue({
    providerUserId: "provider-user-secret",
    email: "member@example.com",
  });
  mocks.createDatabase.mockReturnValue(db);
  mocks.ensureAppUser.mockResolvedValue("internal-app-user-id");
  mocks.getAccountOverview.mockResolvedValue({
    plan: "plus",
    subscriptionStatus: "active",
    creditsRemaining: 1325,
    passesRemaining: 2,
    activeCreditPacks: [],
  });
  mocks.redirect.mockImplementation(() => {
    throw new Error("NEXT_REDIRECT");
  });
});

describe("My Account page", () => {
  it("shows the plan, subscription status, unified balance, and empty pack state", async () => {
    const html = renderToStaticMarkup(await AccountPage(englishPageProps));
    expect(html).toContain("Plus");
    expect(html).toContain("Active");
    expect(html).toContain("1,325");
    expect(html).toContain("One-Time Passes");
    expect(html).toContain(">2<");
    expect(html).not.toContain("Buy One-Time Pass");
    expect(html).toContain("1,000 credits per month");
    expect(html).toContain("No active credit packs.");
    expect(html).toContain("Using ScanInsta on another device?");
    expect(html).toContain("Sign out");
  });

  it("shows active purchased pack balance and expiration", async () => {
    mocks.getAccountOverview.mockResolvedValue({
      plan: "pro",
      subscriptionStatus: "active",
      creditsRemaining: 2575,
      passesRemaining: 1,
      activeCreditPacks: [{
        type: "pack_2500",
        amount: 2500,
        creditsRemaining: 2400,
        expiresAt: new Date("2027-09-26T12:00:00.000Z"),
      }],
    });
    const html = renderToStaticMarkup(await AccountPage(englishPageProps));
    expect(html).toContain("2,500-credit pack");
    expect(html).toContain("2,400 credits remaining");
    expect(html).toContain("Expires Sep 26, 2027");
  });

  it("does not expose internal identity, billing, or grant identifiers", async () => {
    const html = renderToStaticMarkup(await AccountPage(englishPageProps));
    expect(html).not.toContain("provider-user-secret");
    expect(html).not.toContain("internal-app-user-id");
    expect(html).not.toContain("external_subscription_ref");
    expect(html).not.toContain("order-id");
  });

  it("redirects a signed-out visitor to the existing sign-in flow", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    await expect(AccountPage(englishPageProps)).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/auth/sign-in?returnTo=/account");
    expect(mocks.ensureAppUser).not.toHaveBeenCalled();
    expect(mocks.getAccountOverview).not.toHaveBeenCalled();
  });

  it("preserves the locale when a signed-out visitor opens the account page", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    await expect(AccountPage({
      params: Promise.resolve({ locale: "de" }),
    })).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/de/auth/sign-in?returnTo=/de/account",
    );
  });

  it("posts sign-out to the localized logout route", async () => {
    const html = renderToStaticMarkup(await AccountPage({
      params: Promise.resolve({ locale: "de" }),
    }));
    expect(html).toContain('action="/de/auth/logout"');
  });
});
