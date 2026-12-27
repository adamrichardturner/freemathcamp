import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  transpilePackages: ["@fmc/curriculum"],
  // Self-hosting (apps/web/Dockerfile): emit a server with only the files it needs, traced from
  // the repository root so the workspace's packages and pnpm's store come with it.
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname, "../.."),
  // The container's filesystem is read-only, so nothing is written at run time: regenerated
  // pages stay in memory, and optimised images are cached by nginx instead of on disk here
  // (deploy/nginx/freemathcamp.app). This one switch turns off both kinds of write.
  experimental: { isrFlushToDisk: false },
  // Share images read these at render time; make sure they ship with the server functions.
  outputFileTracingIncludes: {
    "/**": ["./node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-*.woff", "./public/logo.svg"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        // Sound effects are fetched ahead of each practice session; keep them cached between visits.
        source: "/sounds/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
