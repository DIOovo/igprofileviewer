import { describe, expect, it } from "vitest";
import { normalizeInstagramUsername } from "./username";

describe("normalizeInstagramUsername", () => {
  it.each([
    ["cristiano", "cristiano"],
    [" @Cristiano ", "cristiano"],
    ["https://instagram.com/cristiano", "cristiano"],
    ["https://www.instagram.com/cristiano/?hl=en#bio", "cristiano"],
  ])("normalizes %s", (input, expected) => {
    expect(normalizeInstagramUsername(input)).toBe(expected);
  });

  it.each([
    "",
    "two words",
    "bad!name",
    "https://example.com/cristiano",
    "https://instagram.com/p/abc",
    "a".repeat(31),
    "a".repeat(201),
  ])("rejects %s", (input) => {
    expect(normalizeInstagramUsername(input)).toBeNull();
  });
});
