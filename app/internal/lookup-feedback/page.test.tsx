import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LookupFeedbackInbox from "./page";

const mocks = vi.hoisted(() => ({ session: vi.fn(), list: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("not found"); } }));
vi.mock("@/lib/auth/server", () => ({ getNeonAuth: () => ({ getSession: mocks.session }) }));
vi.mock("@/lib/entitlements/store", () => ({
  createEntitlementStoreFromEnv: () => ({ listLookupFeedback: mocks.list }),
}));

describe("survey inbox access", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("LOOKUP_FEEDBACK_ENABLED", "true");
    vi.stubEnv("ENTITLEMENT_HASH_SECRET", "local-inbox-key");
    vi.stubEnv("LOOKUP_FEEDBACK_ADMIN_EMAILS", "");
    vi.stubEnv("ADMIN_EMAILS", "Owner@example.test");
    mocks.list.mockResolvedValue([]);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("allows a verified member of the existing administrator list", async () => {
    mocks.session.mockResolvedValue({ data: { user: { email: "owner@example.test", emailVerified: true } } });
    await LookupFeedbackInbox();
    expect(mocks.list).toHaveBeenCalledOnce();
  });

  it("requires a verified email on one of the two allowlists", async () => {
    mocks.session.mockResolvedValueOnce({ data: { user: { email: "owner@example.test", emailVerified: false } } });
    await expect(LookupFeedbackInbox()).rejects.toThrow("not found");
    mocks.session.mockResolvedValueOnce({ data: { user: { email: "other@example.test", emailVerified: true } } });
    await expect(LookupFeedbackInbox()).rejects.toThrow("not found");
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("adds a survey administrator without removing an existing administrator", async () => {
    vi.stubEnv("LOOKUP_FEEDBACK_ADMIN_EMAILS", "survey@example.test");
    for (const email of ["survey@example.test", "owner@example.test"]) {
      mocks.session.mockResolvedValueOnce({ data: { user: { email, emailVerified: true } } });
      await LookupFeedbackInbox();
    }
    expect(mocks.list).toHaveBeenCalledTimes(2);
  });
});
