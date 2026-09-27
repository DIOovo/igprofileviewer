import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createDatabaseFromEnv: vi.fn(),
  runYearlyGrantScheduler: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: mocks.createDatabaseFromEnv }));
vi.mock("@/lib/billing/yearly-grants", () => ({
  runYearlyGrantScheduler: mocks.runYearlyGrantScheduler,
}));

import { GET } from "./route";

const db = { query: vi.fn() };

function request(authorization?: string) {
  const headers = new Headers();
  if (authorization) headers.set("authorization", authorization);
  return new Request("https://scaninsta.com/api/cron/yearly-credit-grants", {
    method: "GET",
    headers,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", "test-secret");
  mocks.createDatabaseFromEnv.mockReturnValue(db);
  mocks.runYearlyGrantScheduler.mockResolvedValue({ processed: 1, granted: 1 });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/cron/yearly-credit-grants", () => {
  it("rejects a request missing the Authorization header", async () => {
    const response = await GET(request());
    expect(response.status).toBe(401);
    expect(mocks.runYearlyGrantScheduler).not.toHaveBeenCalled();
  });

  it("rejects an incorrect secret", async () => {
    const response = await GET(request("Bearer wrong-secret"));
    expect(response.status).toBe(401);
    expect(mocks.runYearlyGrantScheduler).not.toHaveBeenCalled();
  });

  it("runs the scheduler for the correct secret", async () => {
    const response = await GET(request("Bearer test-secret"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ processed: 1, granted: 1 });
    expect(mocks.runYearlyGrantScheduler).toHaveBeenCalledWith(db);
  });

  it("returns 500 when CRON_SECRET is not configured", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const response = await GET(request("Bearer"));
    expect(response.status).toBe(500);
    expect(mocks.runYearlyGrantScheduler).not.toHaveBeenCalled();
  });

  it("returns 500 without leaking details when the scheduler fails", async () => {
    mocks.runYearlyGrantScheduler.mockRejectedValue(new Error("db down"));
    const response = await GET(request("Bearer test-secret"));
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("Scheduler failed");
  });
});