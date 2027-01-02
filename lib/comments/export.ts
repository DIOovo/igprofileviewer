import type { InstagramPostComment } from "@/lib/types";

export const COMMENT_EXPORT_PATH = "/instagram-comments-export";

export function commentExportRows(comments: InstagramPostComment[]) {
  return [
    ["Username", "Display name", "Comment", "Published at (UTC)", "Likes", "Reply count", "Comment URL"],
    ...comments.map((comment) => [
      comment.author.username,
      comment.author.displayName,
      comment.text,
      comment.publishedAt,
      comment.likeCount,
      comment.replyCount,
      comment.url,
    ]),
  ];
}

export function commentsToCsv(comments: InstagramPostComment[]) {
  const csv = commentExportRows(comments).map((row) => row.map((value) => {
    if (value === null) return "";
    if (typeof value === "number") return String(value);
    // Quoting a cell alone does not prevent Excel from evaluating a formula.
    const safe = /^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
  return "\uFEFF" + csv + "\r\n";
}
