// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ locale: "en" }));

vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    useTranslations: (namespace: string) => getT(namespace),
    useLocale: () => mocks.locale,
  };
});

import ToolNavigation from "./ToolNavigation";

afterEach(() => {
  mocks.locale = "en";
  cleanup();
});

describe("ToolNavigation", () => {
  it("links all five launched tools and identifies the active one", () => {
    render(<ToolNavigation active="post" />);

    expect(screen.getByRole("link", { name: "Profile Viewer" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: "Anonymous Story Viewer" }).getAttribute("href"))
      .toBe("/anonymous-story-viewer");
    const post = screen.getByRole("link", { name: "Post Viewer" });
    expect(post.getAttribute("href")).toBe("/post-viewer");
    expect(post.getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Comment Viewer" }).getAttribute("href"))
      .toBe("/comment-viewer");
    expect(screen.getByRole("link", { name: "Highlights Viewer" }).getAttribute("href"))
      .toBe("/highlights-viewer");
    expect(screen.getAllByRole("link")).toHaveLength(5);
  });

  it("shows only the two published Spanish tools", () => {
    mocks.locale = "es";
    render(<ToolNavigation active="story" />);
    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/es", "/es/anonymous-story-viewer",
    ]);
    expect(links[1].getAttribute("aria-current")).toBe("page");
  });
});
