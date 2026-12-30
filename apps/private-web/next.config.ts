import type { NextConfig } from "next";
import { isDemoModeEnabled } from "./src/server/demo/mode";

/**
 * Origin of private object storage, allowed only in connect-src so the browser can PUT to a
 * signed upload URL (F5-08). Read at build time: set ICE24_STORAGE_ORIGIN (or SUPABASE_URL)
 * in the build environment. Plain http is accepted only for loopback test doubles.
 */
function storageOrigin(raw = process.env.ICE24_STORAGE_ORIGIN ?? process.env.SUPABASE_URL) {
  if (!raw) return "";
  try {
    const url = new URL(raw);
    const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    return url.protocol === "https:" || (url.protocol === "http:" && loopback) ? url.origin : "";
  } catch {
    return "";
  }
}
const branchMaps = isDemoModeEnabled() || process.env.ICE24_BRANCH_MAPS === "1";
const connectSrc = ["'self'", storageOrigin(), branchMaps && "https://tiles.openfreemap.org"]
  .filter(Boolean)
  .join(" ");
// `next dev` only: React rebuilds server error stacks with eval; without it every page logs an
// issue and Next pins its badge over the demo panel. Builds never get it (Next CSP guide).
const devEval = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";

const nextConfig: NextConfig = {
  env: { ICE24_BRANCH_MAPS_ENABLED: branchMaps ? "1" : "0" },
  // Isolate the field-test dev server from a developer's running .next/dev instance.
  ...(process.env.ICE24_FIELD_TEST === "1" && process.env.NODE_ENV !== "production"
    ? { distDir: ".next-field-test" }
    : {}),
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          {
            key: "Content-Security-Policy",
            value: `default-src 'self'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${devEval}; connect-src ${connectSrc}`,
          },
        ],
      },
    ];
  },
  // The dev badge sits in a bottom corner, where the demo panel lives; errors still surface.
  devIndicators: false,
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ["@ice24/ui"],
};

export default nextConfig;
