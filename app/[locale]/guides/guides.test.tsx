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

import GuidesPage, { generateMetadata as guidesGenerateMetadata } from "./page";
import PublicProfileDataGuide, {
  generateMetadata as guideAGenerateMetadata,
} from "./public-instagram-profile-data/page";
import ProfileResearchGuide, {
  generateMetadata as guideBGenerateMetadata,
} from "./instagram-profile-research/page";

describe("Guides hub", () => {
  it("renders the hub heading and two guide cards", () => {
    render(createElement(GuidesPage));
    expect(
      screen.getByRole("heading", { level: 1, name: "Instagram Profile Guides" }),
    ).toBeTruthy();
    expect(
      screen.getByText("What Information Is Public on an Instagram Profile?"),
    ).toBeTruthy();
    expect(
      screen.getByText("How to Research a Public Instagram Profile"),
    ).toBeTruthy();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/guides/public-instagram-profile-data",
      "/guides/instagram-profile-research",
    ]);
  });
});

describe("Guide metadata", () => {
  it("sets the hub title and canonical", async () => {
    const metadata = await guidesGenerateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.title).toBe("Instagram Profile Guides — ScanInsta");
    expect(metadata.alternates?.canonical).toBe("https://scaninsta.com/guides");
  });

  it("sets guide A title, canonical, and og url", async () => {
    const metadata = await guideAGenerateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.title).toBe(
      "What Information Is Public on an Instagram Profile?",
    );
    expect(metadata.alternates?.canonical).toBe(
      "https://scaninsta.com/guides/public-instagram-profile-data",
    );
    expect(metadata.openGraph?.url).toBe(
      "https://scaninsta.com/guides/public-instagram-profile-data",
    );
    expect(metadata.description).toBeTruthy();
    expect(metadata.openGraph).toMatchObject({
      title: metadata.title,
      description: metadata.description,
      images: [{ url: "https://scaninsta.com/og.png" }],
    });
    expect(metadata.twitter).toMatchObject({
      title: metadata.title,
      description: metadata.description,
      images: ["https://scaninsta.com/og.png"],
    });
  });

  it("sets guide B title, canonical, and og url", async () => {
    const metadata = await guideBGenerateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.title).toBe(
      "How to Research a Public Instagram Profile",
    );
    expect(metadata.alternates?.canonical).toBe(
      "https://scaninsta.com/guides/instagram-profile-research",
    );
    expect(metadata.openGraph?.url).toBe(
      "https://scaninsta.com/guides/instagram-profile-research",
    );
    expect(metadata.description).toBeTruthy();
    expect(metadata.openGraph).toMatchObject({
      title: metadata.title,
      description: metadata.description,
      images: [{ url: "https://scaninsta.com/og.png" }],
    });
    expect(metadata.twitter).toMatchObject({
      title: metadata.title,
      description: metadata.description,
      images: ["https://scaninsta.com/og.png"],
    });
  });
});

describe("Guide headings", () => {
  it("renders guide A H1", () => {
    render(createElement(PublicProfileDataGuide));
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "What Information Is Public on an Instagram Profile?",
      }),
    ).toBeTruthy();
  });

  it("renders guide B H1", () => {
    render(createElement(ProfileResearchGuide));
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "How to Research a Public Instagram Profile",
      }),
    ).toBeTruthy();
  });
});
