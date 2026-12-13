/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: "standalone",
  async rewrites() {
    if (!process.env.INTERNAL_API_ORIGIN) return [];
    return [
      { source: "/api/v1/:path*", destination: process.env.INTERNAL_API_ORIGIN + "/api/v1/:path*" },
      { source: "/health", destination: process.env.INTERNAL_API_ORIGIN + "/health" },
    ];
  },
};

export default nextConfig;
