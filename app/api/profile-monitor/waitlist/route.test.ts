import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/en.json";

const mocks = vi.hoisted(() => ({ query: vi.fn(), incrementBaseRate: vi.fn() }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: () => ({ query: mocks.query }) }));
vi.mock("@/lib/entitlements/store", () => ({
  createEntitlementStoreFromEnv: () => ({ incrementBaseRate: mocks.incrementBaseRate }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: "emailSubject" | "emailBody") => messages.profileMonitorWaitlist[key],
}));

import { POST } from "./route";

const registration = {
  confirmation_id: "48e685c4-a0f9-49dc-812b-37342f9215c6",
  locale: "en",
  confirmed: false,
  retry_allowed: true,
};
const provider = vi.fn();

function signup(consent = true, origin = "https://scaninsta.com", username: unknown = " @NASA ") {
  return new Request("https://scaninsta.com/api/profile-monitor/waitlist", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: " Pilot@example.test ", consent, locale: "en", username }),
  });
}

beforeEach(() => {
  vi.stubEnv("PROFILE_MONITOR_WAITLIST_ENABLED", "true");
  vi.stubEnv("PROFILE_MONITOR_EMAIL_FROM", "ScanInsta <monitor@scaninsta.com>");
  vi.stubEnv("RESEND_API_KEY", "test-only");
  vi.stubGlobal("fetch", provider);
  provider.mockReset();
  mocks.query.mockReset();
  mocks.incrementBaseRate.mockReset().mockResolvedValue(1);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("monitor waitlist confirmation", () => {
  it("emails the consenting address and records provider acceptance before returning success", async () => {
    mocks.query.mockResolvedValueOnce([registration]).mockResolvedValueOnce([]);
    provider.mockResolvedValue(new Response(null, { status: 200 }));
    const response = await POST(signup());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "registered" });
    expect(mocks.query.mock.calls[0][1]).toEqual(["pilot@example.test", "en", "nasa"]);
    expect(provider).toHaveBeenCalledExactlyOnceWith("https://api.resend.com/emails", expect.objectContaining({
      headers: expect.objectContaining({ "Idempotency-Key": `scaninsta-monitor-waitlist/${registration.confirmation_id}` }),
    }));
    expect(JSON.parse(provider.mock.calls[0][1].body)).toEqual({
      from: "ScanInsta <monitor@scaninsta.com>",
      to: ["pilot@example.test"],
      subject: messages.profileMonitorWaitlist.emailSubject,
      text: messages.profileMonitorWaitlist.emailBody,
    });
    expect(mocks.query.mock.calls[1][0]).toContain("set confirmation_sent_at=now()");
  });

  it("retains the signup if delivery cannot be confirmed and retries with the same email key", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.query.mockResolvedValue([registration]);
    provider.mockRejectedValueOnce(new TypeError("timeout")).mockResolvedValueOnce(new Response(null, { status: 200 }));
    const first = await POST(signup());
    expect(first.status).toBe(202);
    expect(await first.json()).toEqual({ status: "confirmation_pending" });
    expect(mocks.query).toHaveBeenCalledOnce();
    expect((await POST(signup())).status).toBe(200);
    expect(provider.mock.calls[0][1].headers["Idempotency-Key"]).toBe(provider.mock.calls[1][1].headers["Idempotency-Key"]);
  });

  it("does not send again for an already confirmed signup or an expired ambiguous attempt", async () => {
    mocks.query.mockResolvedValueOnce([{ ...registration, confirmed: true }])
      .mockResolvedValueOnce([{ ...registration, retry_allowed: false }]);
    expect((await POST(signup())).status).toBe(200);
    expect((await POST(signup())).status).toBe(202);
    expect(provider).not.toHaveBeenCalled();
  });

  it("rejects signup before saving or sending when consent, same origin, or sender configuration is missing", async () => {
    expect((await POST(signup(false))).status).toBe(400);
    expect((await POST(signup(true, "https://somewhere.example"))).status).toBe(400);
    vi.stubEnv("RESEND_API_KEY", "");
    expect((await POST(signup())).status).toBe(503);
    expect(mocks.query).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });

  it.each([null, "", "   ", "https://example.test/nasa"])("rejects a missing or invalid Instagram username before saving", async (username) => {
    expect((await POST(signup(true, undefined, username))).status).toBe(400);
    expect(mocks.query).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });

  it("enforces a per-address send limit before saving", async () => {
    mocks.incrementBaseRate.mockResolvedValueOnce(1).mockResolvedValueOnce(4);
    expect((await POST(signup())).status).toBe(429);
    expect(mocks.query).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });
});

describe("automatic monitor trial registration", () => {
  beforeEach(() => {
    vi.stubEnv("PROFILE_MONITOR_ENABLED", "true");
    vi.stubEnv("PROFILE_MONITOR_TRIAL_ENABLED", "true");
  });

  it("starts a guest trial directly after submission", async () => {
    mocks.query.mockResolvedValueOnce([{ admitted: true }]);
    const response = await POST(signup());
    expect(await response.json()).toEqual({ status: "trial_received" });
    expect(mocks.query).toHaveBeenCalledExactlyOnceWith(
      "select public.start_profile_monitor_trial($1, $2, $3) as admitted",
      ["pilot@example.test", "en", "nasa"],
    );
    expect(provider).not.toHaveBeenCalled();
  });

  it("shows a retryable capacity response when the daily budget has been reached", async () => {
    mocks.query.mockResolvedValueOnce([{ admitted: false }]);
    const response = await POST(signup());
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ status: "trial_capacity" });
  });
});
