// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ locale: "en" }));

vi.mock("@/i18n/navigation", () => ({
  Link: (props: { href?: string; children?: ReactNode }) =>
    createElement("a", { href: mocks.locale === "en" ? props.href : `/${mocks.locale}${props.href}` }, props.children),
}));

vi.mock("next-intl/server", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    getTranslations: (ns: string) => Promise.resolve(getT(ns)),
    getLocale: () => Promise.resolve(mocks.locale),
  };
});

import Footer from "./Footer";

afterEach(() => {
  mocks.locale = "en";
  cleanup();
});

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
      ["Blog", "/blog"],
      ["Compare viewers", "/vs"],
      ["Is InstaPV down? What still works", "/instapv-alternative"],
      ["Post Viewer", "/post-viewer"],
      ["Comment Viewer", "/comment-viewer"],
      ["Highlights Viewer", "/highlights-viewer"],
      ["Tagged Viewer", "/tagged-viewer"],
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

  it("links to the English Guides page from a localized footer", async () => {
    mocks.locale = "fr";
    render(await Footer());
    expect(screen.getByRole("link", { name: "Guides" }).getAttribute("href")).toBe("/guides");
    expect(screen.getByRole("link", { name: "Highlights Viewer" }).getAttribute("href")).toBe("/fr/highlights-viewer");
    expect(screen.queryByRole("link", { name: "Blog" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Compare viewers" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Tagged Viewer" })).toBeNull();
  });

  it("omits untranslated destinations from the Spanish footer", async () => {
    mocks.locale = "es";
    const { container } = render(await Footer());
    const hrefs = [...container.querySelectorAll("footer nav a")].map((link) => link.getAttribute("href"));
    expect(hrefs).toContain("/guides");
    expect(hrefs).toContain("/es/anonymous-story-viewer");
    for (const path of ["/post-viewer", "/comment-viewer", "/highlights-viewer", "/instapv-alternative"]) {
      expect(hrefs).not.toContain(`/es${path}`);
    }
  });

  it("gives the ToolPilot and SubmitAITools badges explicit width and height", async () => {
    const element = await Footer();
    const { container } = render(element as any);
    const toolPilot = container.querySelector('img[src="/badges/toolpilot-badge.png"]');
    const submitAiTools = container.querySelector('img[src*="submitaitools"]');
    expect(toolPilot?.getAttribute("width")).toBe("175");
    expect(toolPilot?.getAttribute("height")).toBe("39");
    expect(submitAiTools?.getAttribute("width")).toBe("200");
    expect(submitAiTools?.getAttribute("height")).toBe("60");
  });
});
