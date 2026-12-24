export interface TaggedPost {
  url: string;
  thumbnailUrl: string;
  author: string;
  publishedAt: string | null;
  kind: "photo" | "video" | "carousel";
}

export type TaggedResponse =
  | { ok: true; username: string; posts: TaggedPost[] }
  | { ok: false; error: { code: string; message: string } };
