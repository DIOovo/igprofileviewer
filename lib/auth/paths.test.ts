import { describe, expect, it } from "vitest";
import {
  accountPathForLocale,
  localizedPath,
  normalizeAuthReturnTo,
  signInPathForLocale,
} from "./paths";

describe("localized auth paths", () => {
  it("keeps default-locale auth paths unprefixed", () => {
    expect(accountPathForLocale("en")).toBe("/account");
    expect(signInPathForLocale("en")).toBe("/auth/sign-in?returnTo=/account");
    expect(localizedPath("en", "/auth/logout")).toBe("/auth/logout");
  });

  it("preserves supported non-English locale prefixes", () => {
    expect(accountPathForLocale("de")).toBe("/de/account");
    expect(signInPathForLocale("de")).toBe("/de/auth/sign-in?returnTo=/de/account");
    expect(localizedPath("de", "/auth/logout")).toBe("/de/auth/logout");
  });

  it("accepts only known account destinations", () => {
    expect(normalizeAuthReturnTo("/account")).toBe("/account");
    expect(normalizeAuthReturnTo("/de/account")).toBe("/de/account");
    expect(normalizeAuthReturnTo("https://evil.example")).toBe("/");
    expect(normalizeAuthReturnTo("//evil.example")).toBe("/");
    expect(normalizeAuthReturnTo("/de/pricing")).toBe("/");
  });
});
