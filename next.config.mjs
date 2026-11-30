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
  async headers() {
    return [
      {
        source: "/es/:viewer(comment-viewer|post-viewer)",
        headers: [{ key: "X-Robots-Tag", value: "noindex, follow" }],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/es/instapv-alternative", destination: "/instapv-alternative", statusCode: 301 },
      { source: "/comments-viewer", destination: "/comment-viewer", permanent: true },
      { source: "/de/comments-viewer", destination: "/de/comment-viewer", permanent: true },
      { source: "/fr/comments-viewer", destination: "/fr/comment-viewer", permanent: true },
      { source: "/pt-br/comments-viewer", destination: "/pt-br/comment-viewer", permanent: true },
    ];
  },
};

export default withNextIntl(nextConfig);
