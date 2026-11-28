import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  // no screen uses the image service, so it is not offered
  images: { unoptimized: true },
  // see proxy.ts: nothing the app sends comes near this
  experimental: { proxyClientMaxBodySize: '32kb' },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // no other site may show the app inside a frame of its own
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
