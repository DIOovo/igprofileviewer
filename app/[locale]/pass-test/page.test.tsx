import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  notFound: vi.fn(), redirect: vi.fn(), enabled: vi.fn(), authorized: vi.fn(), getCurrentUser: vi.fn(),
}));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound, redirect: mocks.redirect }));
vi.mock("@/lib/auth/server", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/billing/pass-test", () => ({
  isPassTestEnabled: mocks.enabled,
  isPassTestUserAuthorized: mocks.authorized,
  getPassTestProductId: () => null,
  loadPassTestProduct: vi.fn(),
  formatPassTestPrice: vi.fn(),
}));
vi.mock("@/lib/billing/waffo", () => ({ createWaffoClient: () => null }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: () => null }));
vi.mock("@/lib/db/entitlements", () => ({ ensureAppUser: vi.fn(), getAccountOverview: vi.fn() }));
vi.mock("@/lib/db/pass-test", () => ({ checkPassTestDatabase: vi.fn(), getLatestPassTestOrder: vi.fn() }));
import PassTestPage from "./page";

const props = {
  params: Promise.resolve({ locale: "en" }),
  searchParams: Promise.resolve({}),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.notFound.mockImplementation(() => { throw new Error("NEXT_NOT_FOUND"); });
  mocks.redirect.mockImplementation(() => { throw new Error("NEXT_REDIRECT"); });
  mocks.enabled.mockReturnValue(true);
  mocks.getCurrentUser.mockResolvedValue({ providerUserId: "user", email: "user@example.com" });
  mocks.authorized.mockReturnValue(true);
});

describe("restricted Pass test page", () => {
  it("is unavailable while the feature switch is closed", async () => {
    mocks.enabled.mockReturnValue(false);
    await expect(PassTestPage(props)).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("redirects an unauthenticated visitor to sign in", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    await expect(PassTestPage(props)).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/auth/sign-in");
  });

  it("returns not found for a signed-in user outside the server allowlist", async () => {
    mocks.authorized.mockReturnValue(false);
    await expect(PassTestPage(props)).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
