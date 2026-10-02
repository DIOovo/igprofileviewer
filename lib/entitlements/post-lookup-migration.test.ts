import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../db/migrations/20261002000000_post_lookup_usage_operation.sql", import.meta.url),
  "utf8",
);

describe("post lookup usage operation migration", () => {
  it("only extends the usage audit operation values", () => {
    expect(migration).toContain("alter table public.usage_ledger");
    expect(migration).toContain("'profile_lookup', 'post_lookup'");
    expect(migration).not.toMatch(/account_entitlements|credit_grants|credit_reservations|neon_auth/i);
    expect(migration).not.toMatch(/delete\s+from|truncate|drop\s+table/i);
  });
});
