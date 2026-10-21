import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../db/migrations/20261021000000_login_welcome_pass.sql", import.meta.url),
  "utf8",
);

describe("login welcome Pass migration guarantees", () => {
  it("records the lifetime claim and grants one Pass in the same atomic row", () => {
    expect(migration).toContain("grant_login_welcome_pass");
    expect(migration).toContain("insert into public.one_time_pass_grants");
    expect(migration).toContain("'login_welcome_pass:' || p_account_id::text");
    expect(migration).toContain("on conflict (source_order_id) do nothing");
  });

  it("is safe for existing paid balances and does not expire or rewrite grants", () => {
    expect(migration).not.toContain("update public.one_time_pass_grants");
    expect(migration).not.toContain("delete from public.one_time_pass_grants");
    expect(migration).not.toContain("expires_at");
  });

  it("keeps the grant function private to database roles with explicit access", () => {
    expect(migration).toContain("security invoker set search_path = public, pg_temp");
    expect(migration).toContain(
      "revoke all on function public.grant_login_welcome_pass(uuid) from public",
    );
  });
});
