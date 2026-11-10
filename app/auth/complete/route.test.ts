import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  createDatabase: vi.fn(),
  ensureAppUser: vi.fn(),
  grantLoginWelcomePass: vi.fn(),
}));
vi.mock("@/lib/auth/server", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.createDatabase }));
vi.mock("@/lib/db/entitlements", () => ({
  ensureAppUser: mocks.ensureAppUser,
  grantLoginWelcomePass: mocks.grantLoginWelcomePass,
}));
import { GET } from "./route";

const db = { query: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createDatabase.mockReturnValue(db);
  mocks.ensureAppUser.mockResolvedValue("app-user-id");
  mocks.grantLoginWelcomePass.mockResolvedValue(true);
});

describe("GET /auth/complete", () => {
  it.each(["/#search", "/de#search", "/fr#search", "/pt-br#search", "/es#search"])("preserves the safe profile lookup return target %s", async (returnTo) => {
    mocks.getCurrentUser.mockResolvedValue({ providerUserId: "test-user", email: null });
    const response = await GET(new Request(
      `https://scaninsta.com/auth/complete?returnTo=${encodeURIComponent(returnTo)}`,
    ));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`https://scaninsta.com${returnTo}`);
  });

  it("syncs the signed-in Neon Auth user into app_users, then redirects home", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-auth-user-id",
      email: "member@example.com",
    });
    const response = await GET(new Request("https://scaninsta.com/auth/complete"));
    expect(mocks.ensureAppUser).toHaveBeenCalledWith(db, {
      providerUserId: "neon-auth-user-id",
      email: "member@example.com",
    });
    expect(mocks.grantLoginWelcomePass).toHaveBeenCalledWith(db, "app-user-id");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://scaninsta.com/");
  });

  it("redirects home without creating app_users when there is no session", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const response = await GET(new Request("https://scaninsta.com/auth/complete"));
    expect(mocks.createDatabase).not.toHaveBeenCalled();
    expect(mocks.ensureAppUser).not.toHaveBeenCalled();
    expect(mocks.grantLoginWelcomePass).not.toHaveBeenCalled();
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://scaninsta.com/");
  });

  it("still redirects after an idempotent repeat welcome grant", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "existing-neon-auth-user-id",
      email: "existing@example.com",
    });
    mocks.grantLoginWelcomePass.mockResolvedValue(false);

    const response = await GET(new Request("https://scaninsta.com/auth/complete"));

    expect(mocks.grantLoginWelcomePass).toHaveBeenCalledWith(db, "app-user-id");
    expect(response.status).toBe(303);
  });

  it("still redirects home when the app user sync fails", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-auth-user-id",
      email: "member@example.com",
    });
    mocks.ensureAppUser.mockRejectedValue(new Error("db down"));
    const response = await GET(new Request("https://scaninsta.com/auth/complete"));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://scaninsta.com/");
  });

  it("returns the My Account sign-in flow to /account", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-auth-user-id",
      email: "member@example.com",
    });
    const response = await GET(new Request(
      "https://scaninsta.com/auth/complete?returnTo=%2Faccount",
    ));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://scaninsta.com/account");
  });

  it("preserves a supported locale in the account return target", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-auth-user-id",
      email: "member@example.com",
    });
    const response = await GET(new Request(
      "https://scaninsta.com/auth/complete?returnTo=%2Fde%2Faccount",
    ));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://scaninsta.com/de/account");
  });

  it("returns a completed sign-in to the localized one-time checkout resume route", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      providerUserId: "neon-auth-user-id",
      email: "member@example.com",
    });
    const response = await GET(new Request(
      "https://scaninsta.com/auth/complete?returnTo=%2Ffr%2Fbilling%2Fcheckout%2Fresume",
    ));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "https://scaninsta.com/fr/billing/checkout/resume",
    );
  });

  it("does not redirect to an external return target", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const response = await GET(new Request(
      "https://scaninsta.com/auth/complete?returnTo=https%3A%2F%2Fevil.example",
    ));
    expect(response.headers.get("location")).toBe("https://scaninsta.com/");
  });
});
