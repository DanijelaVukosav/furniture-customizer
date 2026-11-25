import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components (and `partialPrefetching`, which REQUIRES it -- they are one coupled
  // decision, not two) are create-next-app defaults in Next 16. Both are off here.
  //
  // Cache Components is a strict new rendering mode, and its interaction with next-intl's
  // setRequestLocale is unverified. MVP #1 has essentially no server-side data to cache --
  // a static hero RSC plus a client-only canvas -- so it buys nothing while adding an
  // unverified variable to the critical path. partialPrefetching is likewise a pure
  // optimisation with nothing to optimise across two routes.
  //
  // Re-evaluate together in Phase 2, when real server data and the catalogue arrive.
  // cacheComponents: true,
  // partialPrefetching: true,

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
        // Fabric maps and future model assets are versioned by filename and never mutated
        // in place, so they can be cached hard. Phase 2 moves these to R2; the plan keeps
        // that a one-line change via NEXT_PUBLIC_ASSET_BASE_URL.
        source: "/textures/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
    ];
  },
};

export default nextConfig;
