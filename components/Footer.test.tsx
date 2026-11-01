// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: (props: { href?: string; children?: ReactNode }) =>
    createElement("a", { href: props.href }, props.children),
}));

vi.mock("next-intl/server", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    getTranslations: (ns: string) => Promise.resolve(getT(ns)),
    getLocale: () => Promise.resolve("en"),
  };
});

import Footer from "./Footer";

afterEach(cleanup);

describe("Footer", () => {
  it("links to the core pages including Guides", async () => {
    const element = await Footer();
    render(element as any);
    for (const [label, href] of [
      ["About", "/about"],
      ["Contact", "/contact"],
      ["Privacy", "/privacy"],
      ["Terms", "/terms"],
      ["Guides", "/guides"],
      ["Is InstaPV down? What still works", "/instapv-alternative"],
      ["Post Viewer", "/post-viewer"],
      ["Comment Viewer", "/comment-viewer"],
      ["Highlights Viewer", "/highlights-viewer"],
      ["Anonymous Story Viewer", "/anonymous-story-viewer"],
    ]) {
      expect(screen.getByRole("link", { name: label }).getAttribute("href")).toBe(href);
    }
  });

  it("shows the official support email as a mailto link", async () => {
    const element = await Footer();
    render(element as any);
    expect(
      screen.getByRole("link", { name: "support@scaninsta.com" }).getAttribute("href"),
    ).toBe("mailto:support@scaninsta.com");
  });
});
