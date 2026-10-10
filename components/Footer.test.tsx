// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: (props: { href?: string; children?: ReactNode }) =>
      createElement("a", { href: props.href }, props.children),
  };
});

import Footer from "./Footer";

afterEach(cleanup);

describe("Footer", () => {
  it("links to the core pages including Guides", () => {
    render(createElement(Footer));
    for (const [label, href] of [
      ["About", "/about"],
      ["Contact", "/contact"],
      ["Privacy", "/privacy"],
      ["Terms", "/terms"],
      ["Guides", "/guides"],
      ["Post Viewer", "/post-viewer"],
      ["Highlights Viewer", "/highlights-viewer"],
      ["Anonymous Story Viewer", "/anonymous-story-viewer"],
    ]) {
      expect(screen.getByRole("link", { name: label }).getAttribute("href")).toBe(href);
    }
  });

  it("shows the official support email as a mailto link", () => {
    render(createElement(Footer));
    expect(
      screen.getByRole("link", { name: "support@scaninsta.com" }).getAttribute("href"),
    ).toBe("mailto:support@scaninsta.com");
  });
});
