import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  createDatabase: vi.fn(),
  resolvePaidAccount: vi.fn(),
}));
vi.mock("@/lib/auth/server", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.createDatabase }));
vi.mock("@/lib/db/entitlements", () => ({ resolvePaidAccount: mocks.resolvePaidAccount }));
import { resolveBillingIdentity } from "./identity";

const db = { query: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCurrentUser.mockResolvedValue({
    providerUserId: "neon-auth-user-id",
    email: "member@example.com",
  });
  mocks.createDatabase.mockReturnValue(db);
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

  it("keeps a valid login without a paid entitlement on Free", async () => {
    mocks.resolvePaidAccount.mockResolvedValue(null);
    await expect(resolveBillingIdentity("anonymous-hash")).resolves.toEqual({
      kind: "anonymous", identityHash: "anonymous-hash", plan: "free",
    });
    expect(mocks.resolvePaidAccount).toHaveBeenCalledWith(db, {
      providerUserId: "neon-auth-user-id",
      email: "member@example.com",
    });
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
