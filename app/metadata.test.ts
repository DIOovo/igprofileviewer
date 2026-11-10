import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", async () => {
  const { getT } = await import("@/tests/intl-helpers");
  return {
    getTranslations: (ns: string) => Promise.resolve(getT(ns)),
    getLocale: () => Promise.resolve("en"),
  };
});

vi.mock("@/lib/feature-flags", () => ({
  isFreeTierEnabled: () => Promise.resolve(true),
}));

// Metadata tests do not render body navigation. Keep next-intl's browser
// navigation module out of this Node-only metadata test.
vi.mock("@/components/ContentSections", () => ({ default: () => null }));

import { generateMetadata as homeGenerateMetadata } from "./[locale]/page";
import { generateMetadata as privacyGenerateMetadata } from "./[locale]/privacy/page";
import { generateMetadata as contactGenerateMetadata } from "./[locale]/contact/page";
import en from "@/messages/en.json";
import { generateMetadata as aboutMetadata } from "./[locale]/about/page";
import { generateMetadata as termsMetadata } from "./[locale]/terms/page";

const image = {
  url: "https://scaninsta.com/og.png",
  width: 1200,
  height: 630,
  alt: "ScanInsta — Instagram Profile Viewer",
};

describe("social metadata", () => {
  it("uses the daily free lookup description for homepage metadata", async () => {
    const home = await homeGenerateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(home.description).toBe(en.home.description);
    expect(home.openGraph?.description).toBe(home.description);
    expect(home.twitter?.description).toBe(home.description);
  });
  it("includes the full OG image on the homepage", async () => {
    const home = await homeGenerateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(home.openGraph).toMatchObject({ images: [image] });
    expect(home.twitter).toMatchObject({
      card: "summary_large_image",
      images: [image.url],
    });
  });

  it("uses about-specific OG and Twitter metadata", async () => {
    const metadata = await aboutMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.openGraph).toMatchObject({
      url: "https://scaninsta.com/about",
      title: "About — ScanInsta",
      description: metadata.description,
      images: [image],
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: "About — ScanInsta",
      description: metadata.description,
      images: [image.url],
    });
  });

  it("uses terms-specific OG and Twitter metadata", async () => {
    const metadata = await termsMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.openGraph).toMatchObject({
      url: "https://scaninsta.com/terms",
      title: "Terms of Service — ScanInsta",
      description: metadata.description,
      images: [image],
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: "Terms of Service — ScanInsta",
      description: metadata.description,
      images: [image.url],
    });
  });

  it.each([
    ["privacy", privacyGenerateMetadata, "Privacy Policy — ScanInsta"],
    ["contact", contactGenerateMetadata, "Contact — ScanInsta"],
  ])("uses %s-specific OG and Twitter metadata", async (path, generateMetadata, title) => {
    const metadata = await generateMetadata({ params: Promise.resolve({ locale: "en" }) });
    expect(metadata.openGraph).toMatchObject({
      url: `https://scaninsta.com/${path}`,
      title,
      description: metadata.description,
      images: [image],
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title,
      description: metadata.description,
      images: [image.url],
    });
  });
});

describe("ads.txt", () => {
  it("keeps the publisher placeholder until a real ID is provided", () => {
    expect(readFileSync(join(process.cwd(), "public/ads.txt"), "utf8").trim()).toBe(
      "google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0",
    );
  });
});
