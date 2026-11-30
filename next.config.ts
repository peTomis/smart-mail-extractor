import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // These files are read at runtime through paths built in code, so Next.js cannot
  // find them by tracing imports. Without this they are missing on Vercel.
  outputFileTracingIncludes: {
    "/*": ["./data/generated/incoming-email.json", "./data/llm-recordings/*.json"],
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
