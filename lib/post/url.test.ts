import { describe, expect, it } from "vitest";
import { normalizeInstagramPostUrl } from "./url";

describe("normalizeInstagramPostUrl", () => {
  it.each(["p", "reel", "tv"])("accepts a public Instagram %s URL", (kind) => {
    expect(normalizeInstagramPostUrl(`https://www.instagram.com/${kind}/DcCH2ZygIiP/?utm_source=copy_link`)).toEqual({
      kind,
      shortcode: "DcCH2ZygIiP",
      url: `https://www.instagram.com/${kind}/DcCH2ZygIiP/`,
    });
  });

  it.each([
    "https://www.instagram.com/nasa/",
    "https://example.com/p/DcCH2ZygIiP/",
    "http://www.instagram.com/p/DcCH2ZygIiP/",
    "not a URL",
  ])("rejects non-post input %s", (input) => {
    expect(normalizeInstagramPostUrl(input)).toBeNull();
  });
});
