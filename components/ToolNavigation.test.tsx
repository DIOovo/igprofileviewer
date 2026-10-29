// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    useTranslations: (namespace: string) => getT(namespace),
    useLocale: () => "en",
  };
});

import ToolNavigation from "./ToolNavigation";

afterEach(cleanup);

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
  });
});
