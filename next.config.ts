import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Only the public demo may be shown inside another site's iframe (e.g. a
  // portfolio); every other page refuses to be framed (clickjacking protection).
  async headers() {
    return [
      {
        source: "/:path((?!demo(?:/|$)).*)",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        ],
      },
      {
        source: "/demo/:path*",
        headers: [{ key: "Content-Security-Policy", value: "frame-ancestors *" }],
      },
    ];
  },
  // Results entry moved out of /admin so team captains can use it too.
  async redirects() {
    return [{ source: "/admin/results", destination: "/results", permanent: false }];
  },
};

export default nextConfig;
