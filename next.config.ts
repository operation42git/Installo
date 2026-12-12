import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

/**
 * One id per build. The client compares it with /api/version to notice a
 * new deploy and update itself. A CI or host commit id wins when present.
 */
const BUILD_ID = process.env.BUILD_ID || process.env.SOURCE_COMMIT || process.env.GIT_SHA || `b${Date.now().toString(36)}`;

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (see Dockerfile).
  output: "standalone",
  generateBuildId: () => BUILD_ID,
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID },
  // Read at runtime from disk, so they must ship with the server bundle.
  outputFileTracingIncludes: { "/**": ["./drizzle/**/*", "./assets/**/*"] },
  // The local embedded database is per machine, never part of a build.
  outputFileTracingExcludes: { "/**": ["./.data/**/*"] },
  // Every screen is per-user and live data, so pages render dynamically.
  serverExternalPackages: ["@electric-sql/pglite", "pdfkit"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);
