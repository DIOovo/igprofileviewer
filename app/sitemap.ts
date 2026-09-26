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
    "/guides",
    "/guides/public-instagram-profile-data",
    "/guides/instagram-profile-research",
  ].map((path) => ({
    url: `${site.url}${path}`,
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : 0.5,
  }));
}
