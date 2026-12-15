import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";
import { withSentryConfig } from "@sentry/nextjs";

import path from "path";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  // @ts-expect-error skipWaiting is commonly used but missing from types
  skipWaiting: true,
  workboxOptions: {
    exclude: [
      /dynamic-css-manifest\.json$/,
      /build-manifest\.json$/,
      /prerender-manifest\.json$/,
      /react-loadable-manifest\.json$/,
      /routes-manifest\.json$/,
      /\.map$/,
      /sitemap\.xml$/,
      // Per-page chunks are fetched on first visit and kept by the runtime
      // cache. Precaching every one made each deploy download hundreds of
      // files for people who open two screens.
      /static\/chunks\/pages\//,
      /static\/chunks\/app\//,
    ],
  },
});

const nextConfig: NextConfig = {
  /* config options */
  reactStrictMode: true,
  output: 'standalone',
  transpilePackages: ['@yq/shared'],
  turbopack: {
    root: path.resolve(__dirname),
  },

  experimental: {
    optimizePackageImports: ['lucide-react', 'framer-motion'],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
      {
        protocol: 'https',
        hostname: '**.qmova.com',
      },
      {
        protocol: 'https',
        hostname: '**.yqbuddy.com',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
    ],
  },
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000',
    NEXT_PUBLIC_BACKEND_URL: process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3000',
    NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:3000',
    NEXT_PUBLIC_SUPER_ADMIN_EMAIL: process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL || '',
    NEXT_PUBLIC_BUILD_TIMESTAMP: new Date().toISOString(),
    NEXT_PUBLIC_BUILD_COMMIT: (function() {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return (require('child_process') as typeof import('child_process')).execSync('git rev-parse --short HEAD').toString().trim();
      } catch {
        return 'unknown';
      }
    })(),
  }
};

export default withSentryConfig(
  withPWA(nextConfig),
  {
    silent: true,
    org: "your-sentry-org",
    project: "your-sentry-project",
    widenClientFileUpload: true,
    disableLogger: true,
    automaticVercelMonitors: true,
  }
);
