import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({ session: vi.fn(), query: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ getNeonAuth: () => ({ getSession: mocks.session }) }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: () => ({ query: mocks.query }) }));

const origin = "https://scaninsta.test";
const user = { id: "verified-user", emailVerified: true, email: "user@example.test" };
const suggestion = { goal: "  Save several stories at once  ", blocker: "  I have to open each story individually.  " };

function submit(body: unknown = suggestion, from = origin) {
  return POST(new Request(`${origin}/api/feature-proposals`, {
    method: "POST",
    headers: { origin: from, "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
}

describe("feature proposal submission", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXT_PUBLIC_LOOKUP_FEATURE_PROPOSALS_ENABLED", "true");
    mocks.session.mockResolvedValue({ data: { user } });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("does not create a proposal for another origin or an unverified visitor", async () => {
    expect((await submit(suggestion, "https://other.test")).status).toBe(403);
    mocks.session.mockResolvedValueOnce({ data: { user: { ...user, emailVerified: false } } });
    expect((await submit()).status).toBe(401);
    mocks.session.mockResolvedValueOnce({ data: null });
    expect((await submit()).status).toBe(401);
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("requires a concrete answer to both prompts", async () => {
    expect((await submit({ ...suggestion, goal: "Z" })).status).toBe(400);
    expect((await submit({ ...suggestion, blocker: "  " })).status).toBe(400);
    expect((await submit({ ...suggestion, goal: "😀😀😀" })).status).toBe(400);
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("uses the authenticated account and distinguishes a repeat submission", async () => {
    mocks.query
      .mockResolvedValueOnce([{ id: "account-id" }]).mockResolvedValueOnce([{ id: "proposal-id" }])
      .mockResolvedValueOnce([{ id: "account-id" }]).mockResolvedValueOnce([]);
    expect(await (await submit({ ...suggestion, accountId: "another-account" })).json()).toEqual({ status: "submitted" });
    expect(mocks.query).toHaveBeenNthCalledWith(2, expect.any(String), [
      "account-id", suggestion.goal.trim(), suggestion.blocker.trim(),
    ]);
    expect(await (await submit()).json()).toEqual({ status: "already_submitted" });
  });
});
