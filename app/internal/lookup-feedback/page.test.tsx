import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LookupFeedbackInbox from "./page";
import { acceptProposal } from "./actions";

const mocks = vi.hoisted(() => ({ session: vi.fn(), list: vi.fn(), query: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("not found"); },
  redirect: (url: string) => { throw new Error(url); },
}));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: () => ({ query: mocks.query }) }));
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
    vi.stubEnv("NEXT_PUBLIC_LOOKUP_FEATURE_PROPOSALS_ENABLED", "false");
    mocks.list.mockResolvedValue([]);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("allows a verified member of the existing administrator list", async () => {
    mocks.session.mockResolvedValue({ data: { user: { email: "owner@example.test", emailVerified: true } } });
    await LookupFeedbackInbox({});
    expect(mocks.list).toHaveBeenCalledOnce();
  });

  it("requires a verified email on one of the two allowlists", async () => {
    mocks.session.mockResolvedValueOnce({ data: { user: { email: "owner@example.test", emailVerified: false } } });
    await expect(LookupFeedbackInbox({})).rejects.toThrow("not found");
    mocks.session.mockResolvedValueOnce({ data: { user: { email: "other@example.test", emailVerified: true } } });
    await expect(LookupFeedbackInbox({})).rejects.toThrow("not found");
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("adds a survey administrator without removing an existing administrator", async () => {
    vi.stubEnv("LOOKUP_FEEDBACK_ADMIN_EMAILS", "survey@example.test");
    for (const email of ["survey@example.test", "owner@example.test"]) {
      mocks.session.mockResolvedValueOnce({ data: { user: { email, emailVerified: true } } });
      await LookupFeedbackInbox({});
    }
    expect(mocks.list).toHaveBeenCalledTimes(2);
  });

  it("requires the same verified administrator to approve an actual proposal", async () => {
    vi.stubEnv("NEXT_PUBLIC_LOOKUP_FEATURE_PROPOSALS_ENABLED", "true");
    const id = "12345678-1234-4234-8234-123456789abc";
    const form = new FormData();
    form.set("id", id);
    mocks.session.mockResolvedValueOnce({ data: { user: { email: "member@example.test", emailVerified: true } } });
    await expect(acceptProposal(form)).rejects.toThrow("not found");
    expect(mocks.query).not.toHaveBeenCalled();

    mocks.session.mockResolvedValue({ data: { user: { email: "owner@example.test", emailVerified: true } } });
    mocks.query.mockResolvedValueOnce([{ id }]).mockResolvedValueOnce([]);
    await expect(acceptProposal(form)).rejects.toThrow("proposalReview=accepted");
    expect(mocks.query).toHaveBeenCalledWith(expect.any(String), [id, "owner@example.test", 233, 7]);
    await expect(acceptProposal(form)).rejects.toThrow("proposalReview=unavailable");
  });
});
