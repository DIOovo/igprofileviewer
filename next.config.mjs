import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "scontent-*.cdninstagram.com",
        port: "",
        pathname: "/v/**",
      },
      {
        protocol: "https",
        hostname: "scontent.cdninstagram.com",
        port: "",
        pathname: "/v/**",
      },
    ],
  },
  async redirects() {
    return [
      { source: "/follower-tracker", destination: "/anonymous-story-viewer", statusCode: 301 },
      { source: "/en/follower-tracker", destination: "/anonymous-story-viewer", statusCode: 301 },
      { source: "/:locale(de|fr|pt-br|es)/follower-tracker", destination: "/:locale/anonymous-story-viewer", statusCode: 301 },
      { source: "/es/comment-viewer", destination: "/comment-viewer", statusCode: 301 },
      { source: "/es/post-viewer", destination: "/post-viewer", statusCode: 301 },
      { source: "/es/instapv-alternative", destination: "/instapv-alternative", statusCode: 301 },
      { source: "/comments-viewer", destination: "/comment-viewer", permanent: true },
      { source: "/de/comments-viewer", destination: "/de/comment-viewer", permanent: true },
      { source: "/fr/comments-viewer", destination: "/fr/comment-viewer", permanent: true },
      { source: "/pt-br/comments-viewer", destination: "/pt-br/comment-viewer", permanent: true },
    ];
  },
};

export default withNextIntl(nextConfig);
