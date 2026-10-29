import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createCommentsPageToken, readCommentsPageToken } from "./pagination";

const secret = "test-signing-secret";
const state = {
  accountId: randomUUID(),
  postUrl: "https://www.instagram.com/p/ABC/",
  shortcode: "ABC",
  sort: "top" as const,
  cursor: "cursor-2",
  page: 2,
  operationId: randomUUID(),
  seenCommentIds: ["comment-1"],
};

describe("comments page tokens", () => {
  it("round-trips signed pagination state", () => {
    const token = createCommentsPageToken(state, secret, 1_000);
    expect(readCommentsPageToken(token, secret, 2_000)).toMatchObject(state);
  });

  it("rejects tampering, expiration and pages beyond the server limit", () => {
    const token = createCommentsPageToken(state, secret, 1_000);
    expect(readCommentsPageToken(`${token}x`, secret, 2_000)).toBeNull();
    expect(readCommentsPageToken(token, secret, 2_000_000)).toBeNull();
    const pageFour = createCommentsPageToken({ ...state, page: 4 }, secret, 1_000);
    expect(readCommentsPageToken(pageFour, secret, 2_000)).toBeNull();
  });
});
