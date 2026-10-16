import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(new URL("./20261017000000_waffo_pass_test_checkout.sql", import.meta.url), "utf8");

describe("restricted Waffo Pass test migration", () => {
  it("adds only an audit table extension and no alternate Pass entitlement", () => {
    expect(sql).toContain("public.waffo_test_orders");
    expect(sql).toContain("product_id text");
    expect(sql).toContain("checkout_session_id text");
    expect(sql).not.toContain("create table public.one_time_pass_grants");
    expect(sql).not.toMatch(/^\s*(drop|truncate|delete)\s/im);
  });

  it("keeps the audit table closed to PUBLIC", () => {
    expect(sql).toContain("revoke all on public.waffo_test_orders from public");
  });
});
