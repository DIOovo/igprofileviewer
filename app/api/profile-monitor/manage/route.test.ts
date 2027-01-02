import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), query: vi.fn(), incrementBaseRate: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ getNeonAuth: () => ({ getSession: mocks.getSession }) }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: () => ({ query: mocks.query }) }));
vi.mock("@/lib/entitlements/store", () => ({
  createEntitlementStoreFromEnv: () => ({ incrementBaseRate: mocks.incrementBaseRate }),
}));

function request(body: object, origin = "https://scaninsta.com") {
  return new Request("https://scaninsta.com/api/profile-monitor/manage", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("PROFILE_MONITOR_ENABLED", "true");
  vi.stubEnv("PROFILE_MONITOR_EMAIL_FROM", "monitor@example.test");
  vi.stubEnv("RESEND_API_KEY", "test-resend-key");
  mocks.incrementBaseRate.mockResolvedValue(1);
  mocks.getSession.mockResolvedValue({ data: { user: { email: "Owner@example.test", emailVerified: true } } });
});

afterEach(() => vi.unstubAllEnvs());

describe("signed-in monitoring access", () => {
  it("rejects anonymous access even if the request supplies a token and an email", async () => {
    mocks.getSession.mockResolvedValue({ data: null });
    expect((await POST(request({ action: "status", token: "old-invite", email: "owner@example.test" }))).status).toBe(401);
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("requires an email verified by ScanInsta", async () => {
    mocks.getSession.mockResolvedValue({ data: { user: { email: "owner@example.test", emailVerified: false } } });
    expect((await POST(request({ action: "bind", username: "nasa" }))).status).toBe(403);
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("looks up approval by the current session, regardless of the email requested by the client", async () => {
    mocks.query.mockResolvedValue([]);
    expect((await POST(request({ action: "status", email: "different-approved@example.test" }))).status).toBe(404);
    expect(mocks.query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("w.email = $1"), ["owner@example.test"]);
  });

  it("only binds one username for the approved session email", async () => {
    mocks.query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ state: "pending", monitor_username: "nasa" }]);
    const response = await POST(request({ action: "bind", username: "@NASA", email: "different@example.test" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ state: "pending", username: "nasa" });
    expect(mocks.query.mock.calls[0]).toEqual([
      expect.stringContaining("monitor_slot is not null"),
      ["owner@example.test", "nasa"],
    ]);
    expect(mocks.query.mock.calls[0][0]).toContain("monitor_username is null");
  });

  it("starts a previously approved trial that was missing a target, using the verified account", async () => {
    vi.stubEnv("PROFILE_MONITOR_TRIAL_ENABLED", "true");
    vi.stubEnv("PROFILE_MONITOR_WAITLIST_ENABLED", "true");
    mocks.query.mockResolvedValueOnce([]).mockResolvedValueOnce([
      { state: "pending", monitor_username: "nasa", trial_ends_at: "2026-12-29T12:00:00Z" },
    ]);
    const response = await POST(request({ action: "startTrial", email: "other@example.test", username: "@NASA" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ state: "pending", username: "nasa", trialEndsAt: "2026-12-29T12:00:00.000Z" });
    expect(mocks.query).toHaveBeenNthCalledWith(1, expect.stringContaining("monitor_username is null"),
      ["owner@example.test", "nasa"]);
  });

  it("rejects requests from other origins before checking session or database", async () => {
    expect((await POST(request({ action: "stop" }, "https://other.example"))).status).toBe(400);
    expect(mocks.getSession).not.toHaveBeenCalled();
    expect(mocks.query).not.toHaveBeenCalled();
  });
});
