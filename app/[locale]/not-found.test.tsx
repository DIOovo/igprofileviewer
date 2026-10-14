// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(cleanup);

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: (props: { href?: string; children?: ReactNode }) =>
      createElement("a", { href: props.href }, props.children),
  };
});

import NotFound, { metadata } from "./not-found";

describe("not-found page", () => {
  it("uses the required title and keeps the page noindex", () => {
    expect(metadata.title).toBe("Page Not Found | ScanInsta");
    expect(metadata.robots).toEqual({ index: false, follow: false });
    // Empty alternates stop the root layout's homepage canonical from leaking
    // onto the 404 page.
    expect(metadata.alternates).toEqual({});
  });

  it("shows 404 and links back to the homepage", () => {
    render(createElement(NotFound));
    expect(screen.getByText("404")).toBeTruthy();
    expect(
      screen.getByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to home" }).getAttribute("href")).toBe("/");
  });
});
