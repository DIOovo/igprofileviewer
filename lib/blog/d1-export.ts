import type { BlogRow } from "./record";

// Replaced by blog:export when preparing a read-only rollback deployment.
export const exportedBlog: readonly BlogRow[] | undefined = undefined;
