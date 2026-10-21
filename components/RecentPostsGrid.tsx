import type { InstagramPost } from "@/lib/types";
import { getTranslations } from "next-intl/server";
import MediaImage from "./MediaImage";

interface RecentPostsGridProps {
  posts: InstagramPost[];
  status: "available" | "empty" | "unavailable" | "insufficient";
  username: string;
}

function postHref(post: InstagramPost): string {
  if (post.url) {
    try {
      const segments = new URL(post.url).pathname.split("/").filter(Boolean);
      const mediaPath = (segment: string) => ["p", "reel", "tv"].includes(segment);
      const media = segments.length === 3 && mediaPath(segments[1])
        ? segments.slice(1)
        : segments.length === 2 && mediaPath(segments[0])
          ? segments
          : null;
      if (media) {
        return `https://www.instagram.com/${media[0]}/${encodeURIComponent(media[1])}/`;
      }
    } catch {
      // Fall back to the post ID when the provider URL is malformed.
    }
  }
  return `https://www.instagram.com/p/${encodeURIComponent(post.id)}/`;
}

export default async function RecentPostsGrid({
  posts,
  status,
  username,
}: RecentPostsGridProps) {
  const t = await getTranslations("recentPosts");

  if (posts.length < 3) {
    return (
      <p className="rounded-xl border border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-500">
        {status === "unavailable"
          ? t("unavailable")
          : t("notAvailable")}
      </p>
    );
  }

  return (
    <div>
      <h3 className="mb-4 text-base font-semibold text-slate-900">
        {t("title")}
      </h3>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {posts.map((post) => (
            <a
              key={post.id}
              href={postHref(post)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("postAriaLabel", { id: post.id, username })}
              className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
            >
              <MediaImage
                src={post.thumbnailUrl}
                alt={t("postAlt", { username })}
                fill
                sizes="(min-width: 640px) 220px, 50vw"
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              {post.isVideo ? (
                <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
                  {t("video")}
                </span>
              ) : null}
            </a>
        ))}
      </div>
    </div>
  );
}
