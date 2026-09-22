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

import GuidesPage, { metadata as guidesMetadata } from "./page";
import PublicProfileDataGuide, {
  metadata as guideAMetadata,
} from "./public-instagram-profile-data/page";
import ProfileResearchGuide, {
  metadata as guideBMetadata,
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
  it("sets the hub title and canonical", () => {
    expect(guidesMetadata.title).toBe("Instagram Profile Guides — ScanInsta");
    expect(guidesMetadata.alternates?.canonical).toBe("/guides");
  });

  it("sets guide A title, canonical, and og url", () => {
    expect(guideAMetadata.title).toBe(
      "What Information Is Public on an Instagram Profile?",
    );
    expect(guideAMetadata.alternates?.canonical).toBe(
      "/guides/public-instagram-profile-data",
    );
    expect(guideAMetadata.openGraph?.url).toBe(
      "https://scaninsta.com/guides/public-instagram-profile-data",
    );
    expect(guideAMetadata.description).toBeTruthy();
    expect(guideAMetadata.openGraph).toMatchObject({
      title: guideAMetadata.title,
      description: guideAMetadata.description,
      images: [{ url: "https://scaninsta.com/og.png" }],
    });
    expect(guideAMetadata.twitter).toMatchObject({
      title: guideAMetadata.title,
      description: guideAMetadata.description,
      images: ["https://scaninsta.com/og.png"],
    });
  });

  it("sets guide B title, canonical, and og url", () => {
    expect(guideBMetadata.title).toBe(
      "How to Research a Public Instagram Profile",
    );
    expect(guideBMetadata.alternates?.canonical).toBe(
      "/guides/instagram-profile-research",
    );
    expect(guideBMetadata.openGraph?.url).toBe(
      "https://scaninsta.com/guides/instagram-profile-research",
    );
    expect(guideBMetadata.description).toBeTruthy();
    expect(guideBMetadata.openGraph).toMatchObject({
      title: guideBMetadata.title,
      description: guideBMetadata.description,
      images: [{ url: "https://scaninsta.com/og.png" }],
    });
    expect(guideBMetadata.twitter).toMatchObject({
      title: guideBMetadata.title,
      description: guideBMetadata.description,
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
