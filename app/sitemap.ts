import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "/",
    "/about",
    "/privacy",
    "/terms",
    "/contact",
    "/pricing",
    "/post-viewer",
    "/highlights-viewer",
    "/anonymous-story-viewer",
    "/guides",
    "/guides/public-instagram-profile-data",
    "/guides/instagram-profile-research",
  ].map((path) => ({
    url: `${site.url}${path}`,
    changeFrequency: path === "/" || path === "/post-viewer" || path === "/highlights-viewer" || path === "/anonymous-story-viewer" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : path === "/post-viewer" || path === "/highlights-viewer" || path === "/anonymous-story-viewer" ? 0.8 : 0.5,
  }));
}
