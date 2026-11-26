import type { NextConfig } from "next";

// Backend (klang-server-v1). The browser only talks to this origin: /api/* is proxied,
// so the httpOnly refresh cookie (path /api/v1/auth) is first-party — same as klang-client.
// Rewrites are fixed at build time: in Docker BACKEND_URL is a build arg.
const BACKEND_URL = (process.env.BACKEND_URL || "http://localhost:9002").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  output: "standalone",
  // dev only: a new ?dpl= on every chunk URL each time `next dev` starts. Dev chunk names do not
  // change when code does, and the Cloudflare tunnel tells browsers to keep .js for 4 hours, so a
  // phone would mix old and new chunks ("module factory is not available").
  ...(process.env.NODE_ENV === "development" && { deploymentId: `dev-${Date.now().toString(36)}` }),
  allowedDevOrigins: (process.env.ALLOWED_DEV_ORIGINS ?? "").split(",").filter(Boolean),
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
  async headers() {
    return [
      {
        // the service worker must always be checked for a new version
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
