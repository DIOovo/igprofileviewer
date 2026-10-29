import type {
  CommentSort,
  CommentsLookupErrorCode,
  InstagramPostComment,
} from "@/lib/types";

export interface CommentsPageData {
  postUrl: string;
  sort: CommentSort;
  comments: InstagramPostComment[];
  total: number | null;
  nextCursor: string | null;
  hasMore: boolean;
}

export type CommentsProviderResult =
  | {
      ok: true;
      page: CommentsPageData;
      providerCreditsUsed: number | null;
    }
  | {
      ok: false;
      error: { code: CommentsLookupErrorCode; message: string };
      providerCreditsUsed: number | null;
    };

export type CommentsServiceResult =
  | {
      ok: true;
      page: CommentsPageData;
      cacheHit: boolean;
      providerCreditsUsed: number;
    }
  | {
      ok: false;
      error: { code: CommentsLookupErrorCode; message: string };
      cacheHit: false;
      providerCreditsUsed: number | null;
    };
