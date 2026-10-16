import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  createDatabase: vi.fn(),
  ensureAppUser: vi.fn(),
  getAccountOverview: vi.fn(),
}));
vi.mock("@/lib/auth/server", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.createDatabase }));
vi.mock("@/lib/db/entitlements", () => ({
  ensureAppUser: mocks.ensureAppUser,
  getAccountOverview: mocks.getAccountOverview,
}));

import { GET } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createDatabase.mockReturnValue({ query: vi.fn() });
  mocks.ensureAppUser.mockResolvedValue("account");
  mocks.getAccountOverview.mockResolvedValue({ creditsRemaining: 125, passesRemaining: 3 });
});

describe("GET /api/account/balance", () => {
  it("returns Credits and Passes as independent balances", async () => {
    mocks.getCurrentUser.mockResolvedValue({ providerUserId: "user", email: "u@example.test" });
    const response = await GET();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ creditsRemaining: 125, passesRemaining: 3 });
  });

  it("does not expose balances without a session", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
    expect(mocks.getAccountOverview).not.toHaveBeenCalled();
  });
});
