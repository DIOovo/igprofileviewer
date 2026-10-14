// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import PrivacyPage from "./page";

describe("Privacy page", () => {
  it("discloses cookies, analytics, and advertising", () => {
    render(createElement(PrivacyPage));
    for (const heading of [
      "Cookies and Similar Technologies",
      "Analytics",
      "Advertising",
    ]) {
      expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
    }
    expect(screen.getByText(/Google Analytics/)).toBeTruthy();
    expect(screen.getByText(/Google AdSense/)).toBeTruthy();
  });

  it("describes active GA4, conditional AdSense, and the rolling cache accurately", () => {
    const { container } = render(createElement(PrivacyPage));
    const text = container.textContent ?? "";
    expect(text).toContain("ScanInsta uses Google Analytics");
    expect(text).not.toContain("If Google Analytics is enabled");
    expect(text).toContain("If Google AdSense is enabled");
    expect(text).toContain("up to 24 hours after a successful lookup");
    expect(text).not.toContain("UTC calendar day");
    expect(text).toContain("do not intentionally send Instagram usernames");
    expect(text).toContain("do not currently offer a separate on-site cookie consent control");
  });

  it("avoids restricted copy", () => {
    const { container } = render(createElement(PrivacyPage));
    const text = (container.textContent ?? "").toLowerCase();
    for (const word of ["anonymous", "real-time", "without them knowing"]) {
      expect(text).not.toContain(word);
    }
  });
});
