import { afterEach, describe, expect, it, vi } from "vitest";
import type { DatabaseClient } from "@/lib/db";
import { manageMonitor } from "./monitor-access";
import { measureMonitorChanges, parseMonitorFeed } from "./monitor-feed";
import { sendMonitorMail } from "./monitor-mail";
import { runProfileMonitor } from "./monitor-scheduler";

vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));

const appId = "48e685c4-a0f9-49dc-812b-37342f9215c6";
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
  it("guards binding against an existing account and returns a conflict for another username", async () => {
    const query = vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([
      { monitor_username: "existing", state: "pending" },
    ]);
    expect(await manageMonitor({ query } as DatabaseClient, "owner@example.test", "bind", "different")).toEqual({ state: "conflict" });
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
    const options = { apiKey: "test-only", sender, now };
    expect(await runProfileMonitor({ query } as DatabaseClient, options)).toMatchObject({ checked: 1 });
    expect(await runProfileMonitor({ query } as DatabaseClient, options)).toMatchObject({ skipped: 1 });
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][0].searchParams.get("include")).toBe("posts");
    expect(query.mock.calls.filter(([sql]) => sql.includes("with advanced")).map(([, params]) => params)).toEqual([
      [appId, "someone", "ig-1", row.monitor_watermark, "2026-12-13T19:00:00.000Z", "2026-12-14", ["https://www.instagram.com/reel/New1/"]],
      ["New", "someone", "ig-1", null, now.toISOString(), "2026-12-14", []],
    ]);
  });

  it("does not query the provider when the monitor has expired between listing and claiming it", async () => {
    const row = { confirmation_id: appId, monitor_username: "someone", monitor_account_id: null, monitor_watermark: null };
    const query = vi.fn().mockResolvedValueOnce([row]).mockResolvedValue([]);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await runProfileMonitor({ query } as DatabaseClient, { apiKey: "test-only", sender, now }))
      .toMatchObject({ checked: 0, skipped: 1 });
    expect(query.mock.calls[1][0]).toContain("w.monitor_trial_ends_at > statement_timestamp()");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends the automatic monitoring approval template when a target was saved with the invitation", async () => {
    const link = "https://www.instagram.com/example.studio/";
    const query = vi.fn().mockResolvedValueOnce([{
      email: "test@example.test", locale: "en", kind: "invite", monitor_username: "example.studio", links: [link],
    }]).mockResolvedValueOnce([]);
    const fetch = vi.fn().mockImplementation(() => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetch);

    expect(await sendMonitorMail({ query } as DatabaseClient, "saved-approval", sender)).toBe("sent");
    const message = JSON.parse(fetch.mock.calls[0][1].body);
    expect(message.text.split("\n\n")).toEqual([
      "inviteBodyScheduled", link, "https://scaninsta.com/internal/profile-monitor/setup?lang=en",
    ]);
  });

  it("reuses a persisted mail ID so a retry after a failed receipt cannot duplicate a Resend delivery", async () => {
    const mail = { email: "test@example.test", locale: "en", kind: "invite", links: [] };
    const query = vi.fn().mockResolvedValueOnce([mail]).mockRejectedValueOnce(Error("DB write failed"))
      .mockResolvedValueOnce([mail]).mockResolvedValueOnce([]);
    const fetch = vi.fn().mockImplementation(() => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await sendMonitorMail({ query } as DatabaseClient, "persisted-id", sender)).toBe("failed");
    expect(await sendMonitorMail({ query } as DatabaseClient, "persisted-id", sender)).toBe("sent");
    expect(fetch.mock.calls.map(([, options]) => options.headers["Idempotency-Key"]))
      .toEqual(["scaninsta-profile-monitor/persisted-id", "scaninsta-profile-monitor/persisted-id"]);
    const message = JSON.parse(fetch.mock.calls[0][1].body);
    expect(message.text).toContain("https://scaninsta.com/internal/profile-monitor/setup?lang=en");
    expect(message.text).toContain("inviteBody\n\n");
    expect(message.text).not.toContain("inviteBodyScheduled");
    expect(query.mock.calls[0][0]).toContain("interval '23 hours'");
  });
});
