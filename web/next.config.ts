import type { NextConfig } from "next";
import { BLOB_HOST } from "./lib/image-loader";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self)" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Our own loader picks who resizes each photo. `loader` stays "default" because any other
    // value switches off /_next/image, which the loader uses for photos in our Blob store.
    loader: "default",
    loaderFile: "./lib/image-loader.ts",
    // Only our own store: every resize is billed, so the optimizer must not work for other sites.
    remotePatterns: [{ protocol: "https", hostname: BLOB_HOST, search: "" }],
    localPatterns: [],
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
