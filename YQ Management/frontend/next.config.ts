import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";
import { withSentryConfig } from "@sentry/nextjs/config";

import path from "path";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  // @ts-expect-error skipWaiting is commonly used but missing from types
  skipWaiting: true,
  // Screens opened by clicking around are kept too, so a reload without a connection still opens them.
  cacheOnFrontEndNav: true,
  // The default reloads the page when the connection returns, which would drop unsaved text and unsent work.
  reloadOnOnline: false,
  extendDefaultRuntimeCaching: true,
  // Films stream when someone watches them. Kept with the offline files, every
  // visitor downloaded every copy of every film.
  publicExcludes: ['!noprecache/**/*', '!media/landing/*.{mp4,webm}'],
  workboxOptions: {
    // These replace the default rules of the same cache name, which would keep API
    // answers (customers, clinical notes) on the device after sign-out.
    runtimeCaching: [
      {
        urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith("/api/"),
        handler: "NetworkOnly",
        options: { cacheName: "apis" },
      },
      {
        urlPattern: ({ sameOrigin, request }) =>
          !sameOrigin && ["image", "font", "style", "script"].includes(request.destination),
        handler: "NetworkFirst",
        options: {
          cacheName: "cross-origin",
          expiration: { maxEntries: 32, maxAgeSeconds: 3600 },
          networkTimeoutSeconds: 10,
        },
      },
    ],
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
  poweredByHeader: false,
  devIndicators: false,
  output: 'standalone',
  transpilePackages: ['@yq/shared'],
  turbopack: {
    root: path.resolve(__dirname),
  },

  // Smart TVs and older tablets run browsers from years ago: see scripts/old-screens.
  webpack(config, { dev, isServer }) {
    if (!dev && !isServer) {
      config.module.rules.push({
        test: /\.(js|mjs|cjs|jsx|ts|tsx)$/,
        enforce: 'post',
        use: [path.resolve(__dirname, 'scripts/old-screens/loader.cjs')],
      });
    }
    return config;
  },

  experimental: {
    // Browser and server code are built in turn, in a process each: one alone ran out of memory.
    // Next leaves this off once a `webpack` function is set.
    webpackBuildWorker: true,
    optimizePackageImports: ['lucide-react', 'framer-motion'],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // Scanning, voice notes and finding the nearest branch; for our own pages only.
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(self)' },
        ],
      },
      {
        source: '/media/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
      },
    ];
  },
  // Wave 3 moved these screens. Temporary (307) so the old URLs can be
  // reused later; the query string is passed through by Next.js.
  async redirects() {
    return [
      { source: '/settings', destination: '/dashboard/settings', permanent: false },
      // The schools page was retired; events replaced it in the industry list.
      { source: '/for/education', destination: '/for', permanent: true },
      { source: '/support', destination: '/help', permanent: true },
      { source: '/docs/help', destination: '/help', permanent: true },
      { source: '/docs/product/getting-started', destination: '/help', permanent: true },
      { source: '/dashboard/people', destination: '/dashboard/customers', permanent: false },
      { source: '/dashboard/journeys', destination: '/dashboard/services', permanent: false },
      { source: '/dashboard/queues', destination: '/dashboard/service-desk', permanent: false },
      { source: '/dashboard/queues/:id', destination: '/dashboard/service-desk?queueId=:id', permanent: false },
      {
        source: '/dashboard/settings/operations',
        has: [{ type: 'query', key: 'tab', value: 'services' }],
        destination: '/dashboard/services',
        permanent: false,
      },
    ];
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
    org: process.env.SENTRY_ORG,
    project: process.env.SENTRY_PROJECT,
    widenClientFileUpload: true,
    webpack: {
      treeshake: {
        removeDebugLogging: true,
      },
      automaticVercelMonitors: true,
    },
  }
);
