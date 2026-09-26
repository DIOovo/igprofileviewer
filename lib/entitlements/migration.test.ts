import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../db/migrations/20260925000000_freemium_entitlements_neon.sql", import.meta.url),
  "utf8",
);

describe("Neon-compatible freemium database migration", () => {
  it("is non-destructive and does not touch Neon Auth internals", () => {
    expect(migration).not.toMatch(/^\s*(drop|truncate)\s/im);
    expect(migration).not.toMatch(/neon_auth|auth\.users|auth\.uid\(|auth\.jwt\(|service_role/i);
  });

  it("owns a provider-neutral application identity table", () => {
    expect(migration).toContain("create table public.app_users");
    expect(migration).toContain("auth_provider_user_id text not null unique");
    expect(migration).toContain("references public.app_users(id)");
  });

  it("retains RPC functions, row locks, and deterministic earliest-expiry allocation", () => {
    expect(migration).toContain("create or replace function public.reserve_profile_credits");
    expect(migration).toContain("for update");
    expect(migration).toContain("order by expires_at asc, created_at asc, id asc");
    expect(migration).toContain("INSUFFICIENT_CREDITS");
  });

  it("models auditable grants, reservations, allocations, usage, and pack expiry", () => {
    expect(migration).toContain("create table public.credit_grants");
    expect(migration).toContain("create table public.credit_reservations");
    expect(migration).toContain("create table public.credit_reservation_allocations");
    expect(migration).toContain("create table public.usage_ledger");
    expect(migration).toContain("p_purchased_at + interval '12 months'");
    expect(migration).toContain("on conflict (account_id, source, external_reference)");
  });
});
