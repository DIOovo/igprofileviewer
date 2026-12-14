import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import MonitorSetupPage from "./page";

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), query: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(path); } }));
vi.mock("next-intl/server", () => ({ getMessages: async () => en }));
vi.mock("@/lib/auth/server", () => ({ getNeonAuth: () => ({ getSession: mocks.getSession }) }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: () => ({ query: mocks.query }) }));

const page = (lang = "en") => MonitorSetupPage({ searchParams: Promise.resolve({ lang }) });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("PROFILE_MONITOR_ENABLED", "true");
});

afterEach(() => vi.unstubAllEnvs());

describe("monitor setup after ScanInsta sign-in", () => {
  it("returns to the localized setup page after sign-in", async () => {
    mocks.getSession.mockResolvedValue({ data: null });
    await expect(page("pt-br")).rejects.toThrow("/pt-br/auth/sign-in?returnTo=%2Finternal%2Fprofile-monitor%2Fsetup%3Flang%3Dpt-br");
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("opens the binding form for a verified, approved email without a token", async () => {
    mocks.getSession.mockResolvedValue({ data: { user: { email: "owner@example.test", emailVerified: true } } });
    mocks.query.mockResolvedValue([{ state: "ready", monitor_username: null }]);
    expect(renderToStaticMarkup(await page())).toContain('name="username"');
    expect(mocks.query).toHaveBeenCalledWith(expect.stringContaining("w.email = $1"), ["owner@example.test"]);
  });

  it("does not show the binding form to a verified email that has not been approved", async () => {
    mocks.getSession.mockResolvedValue({ data: { user: { email: "owner@example.test", emailVerified: true } } });
    mocks.query.mockResolvedValue([]);
    const html = renderToStaticMarkup(await page());
    expect(html).toContain(en.profileMonitoring.notApproved);
    expect(html).not.toContain('name="username"');
  });
});
