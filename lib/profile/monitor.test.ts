import { afterEach, describe, expect, it, vi } from "vitest";
import type { DatabaseClient } from "@/lib/db";
import { manageMonitor, monitorManagementUrl, verifyMonitorToken } from "./monitor-access";
import { measureMonitorChanges, parseMonitorFeed } from "./monitor-feed";
import { sendMonitorMail } from "./monitor-mail";
import { runProfileMonitor } from "./monitor-scheduler";

vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));

const appId = "48e685c4-a0f9-49dc-812b-37342f9215c6";
const secret = "a-test-secret-only-for-monitoring";
const now = new Date("2026-12-14T01:00:00Z");
const sender = { apiKey: "test-resend-key", emailFrom: "monitor@scaninsta.test" };
const profileData = (privateAccount = false) => ({
  success: true,
  data: {
    author: { id: "ig-1", username: "someone", private: privateAccount, posts_count: 2 },
    posts: [
      { post: { url: "https://www.instagram.com/someone/reel/New1/?igsh=remove", published_at: "2026-12-13T19:00:00Z" } },
      { post: { url: "https://www.instagram.com/p/Old2/", published_at: "2026-12-01T00:00:00Z" } },
      { post: { url: "https://other.test/p/Bad/", published_at: "2026-12-13T19:00:00Z" } },
    ],
  },
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("profile monitoring", () => {
  it("keeps invitation credentials in a fragment and rejects a tampered token", () => {
    const url = new URL(monitorManagementUrl(appId, "fr", secret));
    const token = url.hash.slice(1);
    expect(url.searchParams.toString()).toBe("lang=fr");
    expect(verifyMonitorToken(token, secret)).toBe(appId);
    expect(verifyMonitorToken(token.replace(/\.[^.]+$/, "." + "0".repeat(43)), secret)).toBeNull();
  });

  it("guards binding against an existing account and returns a conflict for another username", async () => {
    const query = vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([
      { monitor_username: "existing", state: "pending" },
    ]);
    expect(await manageMonitor({ query } as DatabaseClient, appId, "bind", "different")).toEqual({ state: "conflict" });
    expect(query.mock.calls[0][0]).toContain("monitor_username is null");
    expect(query.mock.calls[0][0]).toContain("monitor_slot is not null");
  });

  it("ignores the first feed's posts, filters non-Instagram URLs and detects only posts newer than the watermark", () => {
    const feed = parseMonitorFeed(profileData(), "someone", now);
    expect(feed?.posts).toHaveLength(2);
    expect(measureMonitorChanges(feed!, null, now).links).toEqual([]);
    const update = measureMonitorChanges(feed!, "2026-12-13T00:00:00Z", now);
    expect(update.links).toEqual(["https://www.instagram.com/reel/New1/"]);
    expect(measureMonitorChanges(feed!, update.watermark, now).links).toEqual([]);
  });

  it("treats private accounts, changed handles and an incomplete provider response as unavailable", () => {
    expect(parseMonitorFeed(profileData(true), "someone", now)).toBeNull();
    expect(parseMonitorFeed(profileData(), "different", now)).toBeNull();
    const partial = profileData();
    partial.data.posts = [];
    expect(parseMonitorFeed(partial, "someone", now)).toBeNull();
  });

  it("fetches a shared profile once, skips an already-claimed replay and queues updates only for established monitors", async () => {
    const row = { confirmation_id: appId, monitor_username: "someone", monitor_account_id: "ig-1", monitor_watermark: "2026-12-13T00:00:00Z" };
    const newUser = { ...row, confirmation_id: "New", monitor_account_id: null, monitor_watermark: null };
    const recycled = { ...row, confirmation_id: "OldOwner", monitor_account_id: "different-id" };
    let claimed = false;
    const query = vi.fn<(sql: string, params?: unknown[]) => Promise<unknown[]>>(async (sql) => {
      if (sql.includes("order by monitor_slot")) return [row, newUser, recycled];
      if (sql.includes("returning username")) {
        if (claimed) return [];
        claimed = true;
        return [{ username: "someone" }];
      }
      return [];
    });
    const fetch = vi.fn().mockImplementation(() => Response.json(profileData()));
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "info").mockImplementation(() => {});
    const options = { apiKey: "test-only", secret, sender, now };
    expect(await runProfileMonitor({ query } as DatabaseClient, options)).toMatchObject({ checked: 1 });
    expect(await runProfileMonitor({ query } as DatabaseClient, options)).toMatchObject({ skipped: 1 });
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][0].searchParams.get("include")).toBe("posts");
    expect(query.mock.calls.filter(([sql]) => sql.includes("with advanced")).map(([, params]) => params)).toEqual([
      [appId, "someone", "ig-1", row.monitor_watermark, "2026-12-13T19:00:00.000Z", "2026-12-14", ["https://www.instagram.com/reel/New1/"]],
      ["New", "someone", "ig-1", null, now.toISOString(), "2026-12-14", []],
    ]);
  });

  it("reuses a persisted mail ID so a retry after a failed receipt cannot duplicate a Resend delivery", async () => {
    const mail = { application_id: appId, email: "test@example.test", locale: "en", kind: "invite" };
    const query = vi.fn().mockResolvedValueOnce([mail]).mockRejectedValueOnce(Error("DB write failed"))
      .mockResolvedValueOnce([mail]).mockResolvedValueOnce([]);
    const fetch = vi.fn().mockImplementation(() => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await sendMonitorMail({ query } as DatabaseClient, "persisted-id", secret, sender)).toBe("failed");
    expect(await sendMonitorMail({ query } as DatabaseClient, "persisted-id", secret, sender)).toBe("sent");
    expect(fetch.mock.calls.map(([, options]) => options.headers["Idempotency-Key"]))
      .toEqual(["scaninsta-profile-monitor/persisted-id", "scaninsta-profile-monitor/persisted-id"]);
    expect(query.mock.calls[0][0]).toContain("interval '23 hours'");
  });
});
