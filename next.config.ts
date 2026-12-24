import type { NextConfig } from "next";

const development = process.env.NODE_ENV !== "production";
const csp = ["default-src 'self'", `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self'", "connect-src 'self'", "form-action 'self'", "frame-ancestors 'none'", "base-uri 'self'", "object-src 'none'"].join("; ");
// Every response carries these. Analytics load from this origin (/umami-init.js, /_rb/), so 'self' covers them.
const securityHeaders = [{ key: "Referrer-Policy", value: "no-referrer" }, { key: "X-Frame-Options", value: "DENY" }, { key: "X-Content-Type-Options", value: "nosniff" }, { key: "Permissions-Policy", value: "accelerometer=(), camera=(), geolocation=(), gyroscope=(), microphone=(), payment=(), usb=()" }, { key: "Content-Security-Policy", value: csp }];
const noStore = [{ key: "Cache-Control", value: "no-store" }];
// CI containers have two CPUs and 6 GiB. The bundler alone takes 5, so they get one page worker, and no build cache, which nothing there reads again.
const nextConfig: NextConfig = {
  // CI checks types in a step of its own (npm run typecheck); a second check beside the bundler ran those containers out of memory.
  ...(process.env.CI === "true" ? { experimental: { cpus: 1, turbopackFileSystemCacheForBuild: false }, typescript: { ignoreBuildErrors: true } } : {}),
  poweredByHeader: false,
  // The seat records of August 2026 moved into the seat pages in December 2026.
  async redirects() {
    return [
      { source: "/browse", destination: "/find", permanent: true },
      // Seats without a vote in the House have no page of their own any more.
      { source: "/seats/seat_house_:place(as|dc|gu|mp|pr|vi)_al_current", destination: "/find", permanent: true },
      { source: "/seats/:id", destination: "/priorities/:id", permanent: true },
      // The index was the home page until December 2026, so shared lists carry their filters there.
      ...["q", "state", "chamber", "cycle", "route", "evidence", "page"].map((key) => ({ source: "/", has: [{ type: "query" as const, key }], destination: "/priorities", permanent: true })),
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...["/build-info.json", "/lookup", "/corrections", "/api/address/:path*", "/api/corrections/:path*"].map((source) => ({ source, headers: noStore })),
    ];
  },
};

export default nextConfig;
