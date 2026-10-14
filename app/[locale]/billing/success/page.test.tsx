// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: (props: { href?: string; children?: ReactNode }) =>
      createElement("a", { href: props.href }, props.children),
  };
});

import BillingSuccessPage, { metadata } from "./page";

describe("Billing success page", () => {
  it("confirms payment received and links back to the viewer", () => {
    render(createElement(BillingSuccessPage));
    expect(screen.getByRole("heading", { level: 1, name: "Payment received" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "View a profile" }).getAttribute("href")).toBe("/#search");
  });

  it("grants nothing: the page is display-only with no action buttons", () => {
    render(createElement(BillingSuccessPage));
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("is excluded from search indexing", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});