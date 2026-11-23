import { describe, expect, it, vi } from "vitest";
import type { DatabaseClient } from "./index";
import {
  commitPaidReservation,
  ensureAppUser,
  grantLoginWelcomePass,
  getAccountOverview,
  hasAvailableCreditPacks,
  insertUsage,
  releasePaidReservation,
  reserveOneTimePass,
  commitOneTimePass,
  releaseOneTimePass,
  prepareHighlightsPass,
  claimHighlightDetailPass,
  reservePaidCredits,
  resolvePaidAccount,
} from "./entitlements";

function database(rows: Record<string, unknown>[] = []): DatabaseClient & { query: ReturnType<typeof vi.fn> } {
  return { query: vi.fn().mockResolvedValue(rows) };
}

describe("ensureAppUser", () => {
  it("upserts the provider user into app_users and returns its stable id", async () => {
    const db = database([{ id: "app-user-id" }]);
    await expect(ensureAppUser(db, {
      providerUserId: "neon-auth-user-id",
      email: "member@example.com",
    })).resolves.toBe("app-user-id");
    expect(db.query.mock.calls[0][0]).toContain("insert into public.app_users");
    expect(db.query.mock.calls[0][0]).toContain("on conflict (auth_provider_user_id)");
    expect(db.query.mock.calls[0][1]).toEqual(["neon-auth-user-id", "member@example.com"]);
  });

  it("maps the same provider user to the same app account on every request", async () => {
    const db = database([{ id: "app-user-id" }]);
    const user = { providerUserId: "neon-auth-user-id", email: "member@example.com" };
    const first = await ensureAppUser(db, user);
    const second = await ensureAppUser(db, user);
    expect(second).toBe(first);
    expect(db.query.mock.calls[1][1]).toEqual(db.query.mock.calls[0][1]);
  });

  it("updates the email on the existing account instead of creating a new one", async () => {
    const db = database([{ id: "app-user-id" }]);
    const id = await ensureAppUser(db, {
      providerUserId: "neon-auth-user-id",
      email: "new-email@example.com",
    });
    expect(id).toBe("app-user-id");
    expect(db.query.mock.calls[0][0]).toContain("set email = excluded.email");
  });

  it("fails loudly when the upsert returns no id", async () => {
    const db = database();
    await expect(ensureAppUser(db, {
      providerUserId: "neon-auth-user-id", email: null,
    })).rejects.toThrow("Failed to resolve app user");
  });
});

describe("grantLoginWelcomePass", () => {
  it("delegates the lifetime-once welcome grant to the atomic database function", async () => {
    const db = database([{ granted: true }]);
    await expect(grantLoginWelcomePass(db, "app-user-id")).resolves.toBe(true);
    expect(db.query).toHaveBeenCalledWith(
      "select public.grant_login_welcome_pass($1::uuid) as granted",
      ["app-user-id"],
    );
  });

  it("reports an already claimed welcome Pass without changing the balance again", async () => {
    const db = database([{ granted: false }]);
    await expect(grantLoginWelcomePass(db, "app-user-id")).resolves.toBe(false);
  });
});

describe("Neon entitlement database adapter", () => {
  it("reads the visible balance and active packs from the same eligible credit grants", async () => {
    const db = database();
    db.query
      .mockResolvedValueOnce([{ plan: "pro", status: "active" }])
      .mockResolvedValueOnce([{ credits_remaining: 2750 }])
      .mockResolvedValueOnce([{ passes_remaining: 2 }])
      .mockResolvedValueOnce([{
        source: "pack_2500",
        credits_total: 2500,
        credits_remaining: 2400,
        expires_at: "2027-09-26T00:00:00.000Z",
      }]);

    await expect(getAccountOverview(
      db,
      "app-user-id",
      new Date("2026-09-26T00:00:00.000Z"),
    )).resolves.toEqual({
      plan: "pro",
      subscriptionStatus: "active",
      planIsGift: false,
      rewardExpiresAt: null,
      creditsRemaining: 2750,
      passesRemaining: 2,
      activeCreditPacks: [{
        type: "pack_2500",
        amount: 2500,
        creditsRemaining: 2400,
        expiresAt: new Date("2027-09-26T00:00:00.000Z"),
      }],
    });

    const balanceSql = String(db.query.mock.calls[1][0]);
    const packsSql = String(db.query.mock.calls[3][0]);
    for (const sql of [balanceSql, packsSql]) {
      expect(sql).toContain("credits_remaining > 0");
      expect(sql).toContain("expires_at > $2::timestamptz");
    }
    expect(packsSql).not.toContain("external_reference");
  });

  it("uses lease-protected database functions for Pass reserve, commit, and release", async () => {
    const db = database([{
      reservation_id: "pass-reservation-id",
      lease_token: "lease-token",
      outcome: "reserved",
    }]);
    const result = await reserveOneTimePass(
      db, "account-id", "operation-id", "post_lookup", "post:abc",
    );
    expect(result.ok).toBe(true);
    expect(db.query.mock.calls[0][0]).toContain("reserve_one_time_pass");
    if (!result.ok) throw new Error("expected Pass reservation");
    db.query.mockResolvedValue([{ committed: true }]);
    await commitOneTimePass(db, result.reservation);
    db.query.mockResolvedValue([{ released: false }]);
    await releaseOneTimePass(db, result.reservation);
    expect(db.query.mock.calls[1][0]).toContain("commit_one_time_pass");
    expect(db.query.mock.calls[1][1]).toEqual(["pass-reservation-id", "lease-token"]);
    expect(db.query.mock.calls[2][0]).toContain("release_one_time_pass");
  });

  it("prepares and claims a Highlights continuation through database functions", async () => {
    const reservation = {
      id: "pass-reservation-id", credits: 0, allocations: [],
      paymentMethod: "pass" as const, leaseToken: "lease-token",
    };
    const db = database([{ prepared: true }]);
    await prepareHighlightsPass(db, reservation, ["highlight-hash"]);
    expect(db.query.mock.calls[0][0]).toContain("prepare_highlights_pass");
    expect(db.query.mock.calls[0][1]).toEqual([
      "pass-reservation-id", "lease-token", ["highlight-hash"],
    ]);

    db.query.mockResolvedValue([{
      reservation_id: "pass-reservation-id", lease_token: "lease-token", outcome: "reserved",
    }]);
    await expect(claimHighlightDetailPass(
      db, "account-id", "operation-id", "list-hash", "highlight-hash",
    )).resolves.toMatchObject({ ok: true, replay: false, reservation });
    expect(db.query.mock.calls[1][0]).toContain("claim_highlight_detail_pass");
  });

  it("recognizes a committed same-detail replay without returning an active lease", async () => {
    const db = database([{
      reservation_id: "pass-reservation-id", lease_token: null, outcome: "already_committed",
    }]);
    await expect(claimHighlightDetailPass(
      db, "account-id", "operation-id", "list-hash", "highlight-hash",
    )).resolves.toEqual({
      ok: true,
      replay: true,
      reservation: {
        id: "pass-reservation-id", credits: 0, allocations: [], paymentMethod: "pass",
      },
    });
  });

  it("maps a provider user to a stable app user before resolving entitlement", async () => {
    const db = database();
    db.query
      .mockResolvedValueOnce([{ id: "app-user-id" }])
      .mockResolvedValueOnce([{
        plan: "plus",
        billing_period_start: "2026-09-01T00:00:00Z",
        billing_period_end: "2026-10-01T00:00:00Z",
      }]);
    await expect(resolvePaidAccount(db, {
      providerUserId: "neon-auth-user-id",
      email: "member@example.com",
    }, new Date("2026-09-25T00:00:00Z"))).resolves.toEqual({
      accountId: "app-user-id", plan: "plus",
    });
    expect(db.query.mock.calls[0][0]).toContain("insert into public.app_users");
    expect(db.query.mock.calls[0][1]).toEqual(["neon-auth-user-id", "member@example.com"]);
    expect(db.query.mock.calls[1][0]).toContain("public.account_entitlements");
    expect(db.query.mock.calls[1][1]).toEqual(["app-user-id", "2026-09-25T00:00:00.000Z"]);
  });

  it("does not grant Paid access without an active entitlement", async () => {
    const db = database();
    db.query
      .mockResolvedValueOnce([{ id: "app-user-id" }])
      .mockResolvedValueOnce([]);
    await expect(resolvePaidAccount(db, {
      providerUserId: "neon-auth-user-id", email: null,
    })).resolves.toBeNull();
  });

  it("calls atomic Postgres functions for reserve, commit, and release", async () => {
    const db = database([{
      reservation_id: "reservation-id",
      allocations: [{ grantId: "grant-id", credits: 1, expiresAt: "2026-10-01T00:00:00Z" }],
    }]);
    const result = await reservePaidCredits(db, "account-id", "operation-id", 1);
    expect(result.ok).toBe(true);
    expect(db.query.mock.calls[0][0]).toContain("reserve_profile_credits");
    if (!result.ok) throw new Error("expected reservation");
    db.query.mockResolvedValue([]);
    await commitPaidReservation(db, result.reservation);
    await releasePaidReservation(db, result.reservation);
    expect(db.query.mock.calls[1][0]).toContain("commit_credit_reservation");
    expect(db.query.mock.calls[2][0]).toContain("release_credit_reservation");
  });

  it("translates an insufficient-credit database error", async () => {
    const db = database();
    db.query.mockRejectedValue(new Error("INSUFFICIENT_CREDITS"));
    await expect(reservePaidCredits(db, "account-id", "operation-id", 1)).resolves.toEqual({
      ok: false, reason: "limit_reached",
    });
  });

  it("writes cache and provider accounting as separate fields", async () => {
    const db = database();
    await insertUsage(db, {
      requestId: "request-id",
      accountId: "account-id",
      anonymousIdentityHash: null,
      usernameHash: "username-hash",
      credits: 1,
      operation: "profile_lookup",
      cacheHit: true,
      plan: "pro",
      allocations: [],
      providerCallPerformed: false,
      providerCreditsUsed: 0,
      outcome: "success",
    });
    expect(db.query.mock.calls[0][0]).toContain("insert into public.usage_ledger");
    expect(db.query.mock.calls[0][1]).toEqual(expect.arrayContaining([true, false, 0]));
  });

  it("detects available credits using the same eligibility rule as reserve_profile_credits", async () => {
    const db = database();
    db.query
      .mockResolvedValueOnce([{ id: "app-user-id" }])
      .mockResolvedValueOnce([{ total: 500 }]);

    await expect(hasAvailableCreditPacks(
      db,
      { providerUserId: "neon-auth-user-id", email: "member@example.com" },
      new Date("2026-09-26T00:00:00Z"),
    )).resolves.toBe(true);

    const sql = String(db.query.mock.calls[1][0]);
    expect(sql).toContain("credits_remaining > 0");
    expect(sql).toContain("expires_at > $2::timestamptz");
    expect(sql).toContain("credit_grants");
    expect(sql).not.toContain("source");
    expect(db.query.mock.calls[1][1]).toEqual(["app-user-id", "2026-09-26T00:00:00.000Z"]);
  });

  it("returns false when no credits remain", async () => {
    const db = database();
    db.query
      .mockResolvedValueOnce([{ id: "app-user-id" }])
      .mockResolvedValueOnce([{ total: 0 }]);

    await expect(hasAvailableCreditPacks(
      db,
      { providerUserId: "neon-auth-user-id", email: null },
    )).resolves.toBe(false);
  });
});
