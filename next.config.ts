import type { NextConfig } from "next";

const APP_VERSION =
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.VERCEL_DEPLOYMENT_ID ||
  "local-dev";

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },

  env: {
    NEXT_PUBLIC_APP_VERSION: APP_VERSION,
  },

  serverExternalPackages: ['canvg', 'pdfjs-dist'],
};

export default nextConfig;
