import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingIncludes: { "/api/**": ["./fixtures/**/*", "./drizzle/**/*"] },
};

export default nextConfig;
