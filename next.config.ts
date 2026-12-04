import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page in Proddle is per-user (auth cookies + RLS), so pages render dynamically per request.
  cacheComponents: false,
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
