import { describe, expect, it } from "vitest";
import {
  isPagePublished,
  getPublishedPagesForLocale,
  getPublishedLocalesForPage,
  allPagePaths,
} from "@/lib/i18n/published-pages";

describe("published pages configuration", () => {
  it("publishes the registered English pages", () => {
    const enPages = getPublishedPagesForLocale("en");
    expect(enPages).toContain("/tagged-viewer");
    expect(enPages).toContain("/vs");
    expect(enPages).toEqual(allPagePaths);
  });

  it("publishes homepage, four viewer tools, and pricing for German, French, and Portuguese", () => {
    const publishedPages = ["/", "/post-viewer", "/comment-viewer", "/highlights-viewer", "/anonymous-story-viewer", "/pricing"];
    expect(getPublishedPagesForLocale("de")).toEqual(publishedPages);
    expect(getPublishedPagesForLocale("fr")).toEqual(publishedPages);
    expect(getPublishedPagesForLocale("pt-br")).toEqual(publishedPages);
  });

  it("publishes only the completed Spanish homepage and anonymous Story Viewer", () => {
    expect(getPublishedPagesForLocale("es")).toEqual(["/", "/anonymous-story-viewer"]);
    expect(isPagePublished("es", "/")).toBe(true);
    expect(isPagePublished("es", "/anonymous-story-viewer")).toBe(true);
    expect(isPagePublished("es", "/pricing")).toBe(false);
  });

  it("correctly reports page publication status", () => {
    expect(isPagePublished("en", "/")).toBe(true);
    expect(isPagePublished("en", "/pricing")).toBe(true);
    expect(isPagePublished("en", "/instapv-alternative")).toBe(true);
    expect(isPagePublished("de", "/")).toBe(true);
    expect(isPagePublished("fr", "/")).toBe(true);
    expect(isPagePublished("pt-br", "/")).toBe(true);
    expect(isPagePublished("de", "/pricing")).toBe(true);
    expect(isPagePublished("fr", "/about")).toBe(false);
    expect(isPagePublished("de", "/instapv-alternative")).toBe(false);
    expect(isPagePublished("pt-br", "/post-viewer")).toBe(true);
    expect(isPagePublished("de", "/comment-viewer")).toBe(true);
    expect(isPagePublished("de", "/highlights-viewer")).toBe(true);
    expect(isPagePublished("fr", "/anonymous-story-viewer")).toBe(true);
  });

  it("adds Spanish only to completed page alternates", () => {
    expect(getPublishedLocalesForPage("/")).toEqual(["en", "de", "fr", "pt-br", "es"]);
    expect(getPublishedLocalesForPage("/pricing")).toEqual(["en", "de", "fr", "pt-br"]);
    expect(getPublishedLocalesForPage("/post-viewer")).toEqual(["en", "de", "fr", "pt-br"]);
    expect(getPublishedLocalesForPage("/comment-viewer")).toEqual(["en", "de", "fr", "pt-br"]);
    expect(getPublishedLocalesForPage("/highlights-viewer")).toEqual(["en", "de", "fr", "pt-br"]);
    expect(getPublishedLocalesForPage("/anonymous-story-viewer")).toEqual(["en", "de", "fr", "pt-br", "es"]);
    expect(getPublishedLocalesForPage("/follower-tracker")).toEqual([]);
  });
});
