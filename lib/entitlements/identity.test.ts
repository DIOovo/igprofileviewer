import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  createDatabase: vi.fn(),
  resolvePaidAccount: vi.fn(),
  hasAvailableCreditPacks: vi.fn(),
  ensureAppUser: vi.fn(),
}));
vi.mock("@/lib/auth/server", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.createDatabase }));
vi.mock("@/lib/db/entitlements", () => ({
  resolvePaidAccount: mocks.resolvePaidAccount,
  hasAvailableCreditPacks: mocks.hasAvailableCreditPacks,
  ensureAppUser: mocks.ensureAppUser,
}));
import { resolveBillingIdentity } from "./identity";

const db = { query: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentUser.mockResolvedValue({
    providerUserId: "neon-auth-user-id",
    email: "member@example.com",
  });
  mocks.createDatabase.mockReturnValue(db);
  mocks.hasAvailableCreditPacks.mockResolvedValue(false);
  mocks.ensureAppUser.mockResolvedValue("app-user-uuid");
});

describe("paid billing identity", () => {
  it("treats an invalid or expired Neon Auth session as Free without creating app users", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    await expect(resolveBillingIdentity("anonymous-hash")).resolves.toEqual({
      kind: "anonymous", identityHash: "anonymous-hash", plan: "free",
    });
    expect(mocks.createDatabase).not.toHaveBeenCalled();
    expect(mocks.resolvePaidAccount).not.toHaveBeenCalled();
  });

  it("keeps a valid login without a paid entitlement or credit packs on Free", async () => {
    mocks.resolvePaidAccount.mockResolvedValue(null);
    mocks.hasAvailableCreditPacks.mockResolvedValue(false);
    await expect(resolveBillingIdentity("anonymous-hash")).resolves.toEqual({
      kind: "anonymous", identityHash: "anonymous-hash", plan: "free",
    });
    expect(mocks.resolvePaidAccount).toHaveBeenCalledWith(db, {
      providerUserId: "neon-auth-user-id",
      email: "member@example.com",
    });
    expect(mocks.hasAvailableCreditPacks).toHaveBeenCalledWith(db, {
      providerUserId: "neon-auth-user-id",
      email: "member@example.com",
    });
  });

  it("routes a logged-in user with credit packs but no subscription to paid path", async () => {
    mocks.resolvePaidAccount.mockResolvedValue(null);
    mocks.hasAvailableCreditPacks.mockResolvedValue(true);
    await expect(resolveBillingIdentity("anonymous-hash")).resolves.toEqual({
      kind: "account", accountId: "app-user-uuid", plan: "free",
    });
    expect(mocks.ensureAppUser).toHaveBeenCalledWith(db, {
      providerUserId: "neon-auth-user-id",
      email: "member@example.com",
    });
  });

  it("resolves a logged-in free account when the user explicitly selects a Pass", async () => {
    mocks.resolvePaidAccount.mockResolvedValue(null);
    await expect(resolveBillingIdentity("anonymous-hash", "pass")).resolves.toEqual({
      kind: "account", accountId: "app-user-uuid", plan: "free",
    });
    expect(mocks.ensureAppUser).toHaveBeenCalled();
    expect(mocks.hasAvailableCreditPacks).not.toHaveBeenCalled();
  });

  it("does not check credit packs when an active subscription exists", async () => {
    mocks.resolvePaidAccount.mockResolvedValue({ accountId: "app-user-uuid", plan: "plus" });
    await expect(resolveBillingIdentity("anonymous-hash")).resolves.toEqual({
      kind: "account", accountId: "app-user-uuid", plan: "plus",
    });
    expect(mocks.hasAvailableCreditPacks).not.toHaveBeenCalled();
  });

  it.each(["plus", "pro", "team"] as const)(
    "maps a Neon Auth user through the app account to the %s entitlement",
    async (plan) => {
      mocks.resolvePaidAccount.mockResolvedValue({ accountId: "app-user-uuid", plan });
      await expect(resolveBillingIdentity("anonymous-hash")).resolves.toEqual({
        kind: "account", accountId: "app-user-uuid", plan,
      });
    },
  );
});
