import type { NextConfig } from "next";
const config: NextConfig = {
  // The deployed commit, baked into the page so an open app can tell when a
  // newer version is live (compared with /api/version).
  env: { APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
  turbopack: {},
  experimental: {
    agentUpgrade: "security",
  },
  serverExternalPackages: ["better-sqlite3"],
  webpack(config, { dev }) {
    if (dev)
      config.watchOptions = {
        ...config.watchOptions,
        poll: 1500,
        aggregateTimeout: 300,
      };
    return config;
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
        ],
      },
    ];
  },
};
export default config;

