import { describe, expect, it } from "vitest";
import { normalizeHighlightId } from "./id";

describe("normalizeHighlightId", () => {
  it.each([["18067016518767507", "18067016518767507"], ["highlight:18067016518767507", "18067016518767507"]])("normalizes %s", (input, expected) => {
    expect(normalizeHighlightId(input)).toBe(expected);
  });
  it.each(["", "abc", "highlight:", "123/456", "1".repeat(41)])("rejects %s", (input) => {
    expect(normalizeHighlightId(input)).toBeNull();
  });
});
