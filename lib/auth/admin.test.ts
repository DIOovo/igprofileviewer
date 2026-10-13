import { afterEach, describe, expect, it } from "vitest";
import { isAdmin } from "./admin";

afterEach(() => {
  delete process.env.ADMIN_EMAILS;
});

describe("isAdmin", () => {
  it("returns false for null email", () => {
    process.env.ADMIN_EMAILS = "admin@example.com";
    expect(isAdmin(null)).toBe(false);
  });

  it("returns false when ADMIN_EMAILS is not set", () => {
    expect(isAdmin("anyone@example.com")).toBe(false);
  });

  it("returns false when ADMIN_EMAILS is empty", () => {
    process.env.ADMIN_EMAILS = "";
    expect(isAdmin("anyone@example.com")).toBe(false);
  });

  it("matches a single admin email (case-insensitive)", () => {
    process.env.ADMIN_EMAILS = "Admin@Example.com";
    expect(isAdmin("admin@example.com")).toBe(true);
    expect(isAdmin("ADMIN@EXAMPLE.COM")).toBe(true);
  });

  it("matches within a comma-separated list", () => {
    process.env.ADMIN_EMAILS = "a@example.com, b@example.com , c@example.com";
    expect(isAdmin("b@example.com")).toBe(true);
    expect(isAdmin("d@example.com")).toBe(false);
  });

  it("trims whitespace around emails", () => {
    process.env.ADMIN_EMAILS = "  admin@example.com  ";
    expect(isAdmin("admin@example.com")).toBe(true);
  });

  it("does not match partial emails", () => {
    process.env.ADMIN_EMAILS = "admin@example.com";
    expect(isAdmin("notadmin@example.com")).toBe(false);
    expect(isAdmin("admin@example.com.evil.com")).toBe(false);
  });
});
