import { createHmac, timingSafeEqual } from "node:crypto";
import type { CommentSort } from "@/lib/types";

export const COMMENTS_MAX_PAGES = 3;
const TOKEN_TTL_SECONDS = 20 * 60;
const MAX_TOKEN_LENGTH = 16_384;

export interface CommentsPageState {
  accountId: string;
  postUrl: string;
  shortcode: string;
  sort: CommentSort;
  cursor: string;
  page: number;
  operationId: string;
  seenCommentIds: string[];
  expiresAt: number;
}

function signature(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function createCommentsPageToken(
  state: Omit<CommentsPageState, "expiresAt">,
  secret: string,
  now = Date.now(),
) {
  const encoded = Buffer.from(JSON.stringify({
    ...state,
    expiresAt: Math.floor(now / 1_000) + TOKEN_TTL_SECONDS,
  })).toString("base64url");
  return `${encoded}.${signature(encoded, secret)}`;
}

export function readCommentsPageToken(
  token: unknown,
  secret: string,
  now = Date.now(),
): CommentsPageState | null {
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return null;
  const [encoded, suppliedSignature, extra] = token.split(".");
  if (!encoded || !suppliedSignature || extra) return null;
  const expectedSignature = signature(encoded, secret);
  const supplied = Buffer.from(suppliedSignature);
  const expected = Buffer.from(expectedSignature);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;

  try {
    const value = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<CommentsPageState>;
    if (
      typeof value.accountId !== "string"
      || typeof value.postUrl !== "string"
      || typeof value.shortcode !== "string"
      || (value.sort !== "top" && value.sort !== "recent")
      || typeof value.cursor !== "string"
      || !Number.isInteger(value.page)
      || Number(value.page) < 2
      || Number(value.page) > COMMENTS_MAX_PAGES
      || typeof value.operationId !== "string"
      || !Array.isArray(value.seenCommentIds)
      || value.seenCommentIds.some((id) => typeof id !== "string")
      || value.seenCommentIds.length > 45
      || typeof value.expiresAt !== "number"
      || value.expiresAt < Math.floor(now / 1_000)
    ) return null;
    return value as CommentsPageState;
  } catch {
    return null;
  }
}
