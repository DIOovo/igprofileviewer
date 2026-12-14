import { describe, expect, it } from "vitest";
import {
  accountPathForLocale,
  authCompletionPath,
  PROFILE_MONITOR_ADMIN_PATH,
  checkoutResumePathForLocale,
  localeForPath,
  localizedPath,
  normalizeAuthReturnTo,
  normalizeToolReturnTo,
  profileMonitorSetupPath,
  profileMonitorSignInPath,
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

  it("allows only exact localized homepage search anchors", () => {
    for (const path of ["/#search", "/de#search", "/fr#search", "/pt-br#search", "/es#search"]) {
      expect(normalizeAuthReturnTo(path)).toBe(path);
    }
    for (const path of ["//evil.example/#search", "/\\evil.example#search", "/de?next=https://evil.example#search", "/#https://evil.example", "/xx#search"]) {
      expect(normalizeAuthReturnTo(path)).toBe("/");
    }
  });

  it("allows only the dedicated localized checkout resume route after sign-in", () => {
    expect(checkoutResumePathForLocale("en")).toBe("/billing/checkout/resume");
    expect(checkoutResumePathForLocale("de")).toBe("/de/billing/checkout/resume");
    expect(normalizeAuthReturnTo("/billing/checkout/resume")).toBe("/billing/checkout/resume");
    expect(normalizeAuthReturnTo("/fr/billing/checkout/resume")).toBe("/fr/billing/checkout/resume");
    expect(normalizeAuthReturnTo("/billing/checkout/resume?next=https://evil.example")).toBe("/");
  });

  it("only allows the exact suggestion section of a localized account as a sign-in destination", () => {
    expect(normalizeAuthReturnTo("/account#feature-suggestions")).toBe("/account#feature-suggestions");
    expect(normalizeAuthReturnTo("/es/account#feature-suggestions")).toBe("/es/account#feature-suggestions");
    expect(normalizeAuthReturnTo("//example.test/account#feature-suggestions")).toBe("/");
  });

  it("allows only the exact monitoring admin return path", () => {
    expect(normalizeAuthReturnTo(PROFILE_MONITOR_ADMIN_PATH)).toBe(PROFILE_MONITOR_ADMIN_PATH);
    expect(authCompletionPath(PROFILE_MONITOR_ADMIN_PATH)).toBe("/auth/complete?returnTo=%2Finternal%2Fprofile-monitor");
    expect(normalizeAuthReturnTo("/internal/profile-monitor/setup")).toBe("/");
    expect(normalizeAuthReturnTo("/internal/profile-monitor?returnTo=https://evil.example")).toBe("/");
  });

  it("returns signed-in users only to supported monitoring setup destinations", () => {
    const setup = profileMonitorSetupPath("pt-br");
    expect(setup).toBe("/internal/profile-monitor/setup?lang=pt-br");
    expect(normalizeAuthReturnTo(setup)).toBe(setup);
    expect(profileMonitorSignInPath("pt-br")).toBe(`/pt-br/auth/sign-in?returnTo=${encodeURIComponent(setup)}`);
    expect(normalizeAuthReturnTo("/internal/profile-monitor/setup?lang=xx")).toBe("/");
    expect(normalizeAuthReturnTo(`${setup}&next=https://evil.example`)).toBe("/");
  });

  it("keeps tool return paths on-site and falls back within the current locale", () => {
    expect(normalizeToolReturnTo("/de/post-viewer", "de")).toBe("/de/post-viewer");
    expect(normalizeToolReturnTo("/highlights-viewer", "en")).toBe("/highlights-viewer");
    expect(normalizeToolReturnTo("https://evil.example", "fr")).toBe("/fr");
    expect(normalizeToolReturnTo("//evil.example", "pt-br")).toBe("/pt-br");
    expect(normalizeToolReturnTo("/de/account", "de")).toBe("/de");
    expect(localeForPath("/pt-br/anonymous-story-viewer")).toBe("pt-br");
  });
});
