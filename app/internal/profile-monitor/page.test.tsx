import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { approveMonitor } from "./actions";
import MonitorAdmin from "./page";

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), query: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error(path); },
  notFound: () => { throw new Error("not found"); },
}));
vi.mock("@/lib/auth/server", () => ({ getNeonAuth: () => ({ getSession: mocks.getSession }) }));
vi.mock("@/lib/db", () => ({ createDatabaseFromEnv: () => ({ query: mocks.query }) }));

const applicants = [{ confirmation_id: "test-id", email: "applicant@example.test", monitor_slot: null }];
const page = () => MonitorAdmin({ searchParams: Promise.resolve({}) });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("ADMIN_EMAILS", "owner@example.test");
  vi.stubEnv("PROFILE_MONITOR_ADMIN_EMAILS", "monitor@example.test");
  vi.stubEnv("LOOKUP_FEEDBACK_ADMIN_EMAILS", "feedback@example.test");
  vi.stubEnv("PROFILE_MONITOR_ENABLED", "true");
  vi.stubEnv("PROFILE_MONITOR_SIGNING_SECRET", "test-secret-for-monitoring-page-only");
  vi.stubEnv("PROFILE_MONITOR_EMAIL_FROM", "monitor@scaninsta.test");
  vi.stubEnv("RESEND_API_KEY", "test-only");
  mocks.query.mockResolvedValue(applicants);
});

afterEach(() => vi.unstubAllEnvs());

describe("profile monitoring administration", () => {
  it("redirects signed-out visitors to ScanInsta login with the approval page as the return path", async () => {
    mocks.getSession.mockResolvedValue({ data: null });
    await expect(page()).rejects.toThrow("/auth/sign-in?returnTo=%2Finternal%2Fprofile-monitor");
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it.each([
    { email: "member@example.test", emailVerified: true },
    { email: "owner@example.test", emailVerified: false },
    { email: "feedback@example.test", emailVerified: true },
  ])("shows the permission message without reading applications for an unauthorized session", async (user) => {
    mocks.getSession.mockResolvedValue({ data: { user } });
    const html = renderToStaticMarkup(await page());
    expect(html).toContain("需要管理员权限");
    expect(html).not.toContain("applicant@example.test");
    expect(mocks.query).not.toHaveBeenCalled();
    await expect(approveMonitor(new FormData())).rejects.toThrow("not found");
  });

  it.each(["OWNER@example.test", "monitor@example.test"])("shows the approval list to a verified administrator", async (email) => {
    mocks.getSession.mockResolvedValue({ data: { user: { email, emailVerified: true } } });
    const html = renderToStaticMarkup(await page());
    expect(html).toContain("applicant@example.test");
    expect(html).toContain("通过并发送邀请");
    expect(mocks.query).toHaveBeenCalledOnce();
  });
});
