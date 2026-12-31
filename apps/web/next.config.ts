import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ["@project-hub/core", "@project-hub/github", "@project-hub/phms"],
};

export default nextConfig;
