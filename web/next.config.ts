import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self)" },
];

const nextConfig: NextConfig = {
  // Self-contained server for the Docker image (Dockerfile). Off elsewhere: Vercel packages the
  // app itself, and `next start` does not support it.
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Our own loader: Cloudinary resizes its photos, everything else is served as is. Vercel's
    // optimizer is off because the Hobby plan's 5,000 monthly transformations ran out.
    loader: "custom",
    loaderFile: "./lib/image-loader.ts",
    // Product photos come from whichever storage driver the backend uses (Cloudinary, Blob, S3,
    // or the local driver in dev), so allow any https host plus the local API.
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "localhost" },
      { protocol: "http", hostname: "127.0.0.1" },
    ],
    // Local-driver images are served from localhost, which the optimizer refuses by default.
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
