const USERNAME_PATTERN = /^[A-Za-z0-9._]{1,30}$/;

export function normalizeInstagramUsername(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let candidate = raw.trim();

  if (candidate.length > 200) return null;

  if (/^https?:\/\//i.test(candidate)) {
    try {
      const url = new URL(candidate);
      const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
      if (hostname !== "instagram.com") return null;

      const segments = url.pathname.split("/").filter(Boolean);
      if (segments.length !== 1) return null;
      candidate = segments[0];
    } catch {
      return null;
    }
  }

  candidate = candidate.replace(/^@/, "");
  return USERNAME_PATTERN.test(candidate) ? candidate.toLowerCase() : null;
}
