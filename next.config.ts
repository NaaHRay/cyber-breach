import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // A stray package.json/lockfile in the home folder would otherwise be picked as the root.
  turbopack: { root: __dirname },
  // Dev server only: let lab laptops/phones on the local network load the app by IP (Next blocks other origins by default).
  allowedDevOrigins: ["127.0.0.1", "192.168.*.*", "10.*.*.*", "172.*.*.*"],
};

export default nextConfig;
