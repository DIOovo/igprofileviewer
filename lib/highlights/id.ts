const HIGHLIGHT_ID_PATTERN = /^(?:highlight:)?([0-9]{1,40})$/;

export function normalizeHighlightId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const match = raw.trim().match(HIGHLIGHT_ID_PATTERN);
  return match?.[1] ?? null;
}
