import { afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ cookie: vi.fn(), header: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.cookie }), headers: async () => ({ get: mocks.header }),
}));
import { resolveCurrency } from "./currency-server";
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });
describe("provider-aware display currency", () => {
  it("shows USD base prices for Dodo despite a previous EUR cookie", async () => {
    vi.stubEnv("BILLING_PROVIDER", "dodo");
    mocks.cookie.mockReturnValue({ value: "EUR" }); mocks.header.mockReturnValue("DE");
    expect(await resolveCurrency("de")).toBe("USD");
  });
  it("preserves Waffo's manual EUR choice and geo detection", async () => {
    vi.stubEnv("BILLING_PROVIDER", "waffo");
    mocks.cookie.mockReturnValue({ value: "EUR" });
    expect(await resolveCurrency("en")).toBe("EUR");
    mocks.cookie.mockReturnValue(undefined); mocks.header.mockReturnValue("DE");
    expect(await resolveCurrency("de")).toBe("EUR");
  });
});
