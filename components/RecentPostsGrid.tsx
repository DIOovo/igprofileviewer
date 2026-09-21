import type { InstagramPost } from "@/lib/types";

interface RecentPostsGridProps {
  posts: InstagramPost[];
  status: "available" | "empty" | "unavailable" | "insufficient";
  username: string;
}

export default function RecentPostsGrid({
  posts,
  status,
  username,
}: RecentPostsGridProps) {
  if (posts.length < 3) {
    return (
      <p className="rounded-xl border border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-500">
        {status === "unavailable"
          ? "Recent posts are temporarily unavailable."
          : "Recent posts are not available for this profile right now."}
      </p>
    );
  }

  return (
    <div>
      <h3 className="mb-4 text-base font-semibold text-slate-900">
        Recent Posts
      </h3>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {posts.map((post) => (
            <a
              key={post.id}
              href={post.url ?? `https://www.instagram.com/p/${post.id}/`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Instagram post ${post.id} by ${username}`}
              className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={post.thumbnailUrl}
                alt={`Post by ${username}`}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              {post.isVideo ? (
                <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
                  Video
                </span>
              ) : null}
            </a>
        ))}
      </div>
    </div>
  );
}
