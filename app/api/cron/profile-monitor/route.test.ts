import { afterEach, describe, expect, it, vi } from "vitest";

const run = vi.hoisted(() => vi.fn());
vi.mock("@/lib/profile/monitor-scheduler", () => ({ runProfileMonitor: run }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: () => ({ query: vi.fn() }) }));

import { GET } from "./route";

const request = (authorization: string) => new Request("https://scaninsta.com/api/cron/profile-monitor", {
  headers: { Authorization: authorization },
});

afterEach(() => {
  run.mockReset();
  vi.unstubAllEnvs();
});

describe("profile monitor cron", () => {
  it("rejects unauthorized invocations before polling any profile", async () => {
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("PROFILE_MONITOR_ENABLED", "true");
    expect((await GET(request("Bearer wrong"))).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it("stays dormant until explicitly enabled and fully configured", async () => {
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.stubEnv("PROFILE_MONITOR_ENABLED", "false");
    expect(await (await GET(request("Bearer test-secret"))).json()).toEqual({ disabled: true });
    vi.stubEnv("PROFILE_MONITOR_ENABLED", "true");
    vi.stubEnv("PROFILE_MONITOR_SIGNING_SECRET", "");
    expect((await GET(request("Bearer test-secret"))).status).toBe(503);
    expect(run).not.toHaveBeenCalled();
  });
});
