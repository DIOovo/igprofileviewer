export interface NormalizedInstagramPostUrl {
  url: string;
  shortcode: string;
  kind: "p" | "reel" | "tv";
}

export function normalizeInstagramPostUrl(input: unknown): NormalizedInstagramPostUrl | null {
  if (typeof input !== "string" || input.length > 2_048) return null;

  let parsed: URL;
  try {
    parsed = new URL(input.trim());
  } catch {
    return null;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (parsed.protocol !== "https:" || !["instagram.com", "www.instagram.com"].includes(hostname)) {
    return null;
  }

  const match = parsed.pathname.match(/^\/(p|reel|tv)\/([A-Za-z0-9_-]+)\/?$/);
  if (!match) return null;
  const kind = match[1] as NormalizedInstagramPostUrl["kind"];
  const shortcode = match[2];
  return {
    kind,
    shortcode,
    url: `https://www.instagram.com/${kind}/${shortcode}/`,
  };
}
