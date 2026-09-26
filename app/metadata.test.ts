import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { metadata as home } from "./layout";
import { metadata as about } from "./about/page";
import { metadata as privacy } from "./privacy/page";
import { metadata as terms } from "./terms/page";
import { metadata as contact } from "./contact/page";
import { site } from "@/lib/site";

const image = {
  url: "https://scaninsta.com/og.png",
  width: 1200,
  height: 630,
  alt: "ScanInsta — Instagram Profile Viewer",
};

describe("social metadata", () => {
  it("uses the same free-to-start description for homepage metadata", () => {
    expect(site.description).toBe(
      "View any public Instagram profile instantly — photo, bio, follower count and recent posts. No login, no password, no app. Free to start.",
    );
    expect(home.description).toBe(site.description);
    expect(home.openGraph?.description).toBe(site.description);
    expect(home.twitter?.description).toBe(site.description);
  });
  it("includes the full OG image on the homepage", () => {
    expect(home.openGraph).toMatchObject({ images: [image] });
    expect(home.twitter).toMatchObject({
      card: "summary_large_image",
      images: [image.url],
    });
  });

  it.each([
    ["about", about, "About — ScanInsta"],
    ["privacy", privacy, "Privacy Policy — ScanInsta"],
    ["terms", terms, "Terms of Service — ScanInsta"],
    ["contact", contact, "Contact — ScanInsta"],
  ])("uses %s-specific OG and Twitter metadata", (path, metadata, title) => {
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
