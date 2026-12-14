import type { NextConfig } from 'next';

const apiUrl = (process.env.API_URL ?? 'http://localhost:3103').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  transpilePackages: ['@qriodine/ui', '@qriodine/utils'],
  reactStrictMode: true,
  // Same-origin API: a phone only needs to reach this app, and no CORS is involved.
  async rewrites() {
    return [{ source: '/api/v1/public/:path*', destination: `${apiUrl}/api/v1/public/:path*` }];
  },
  async headers() {
    return [
      {
        // The URL contains the table token, so never leak it to other sites or search engines.
        source: '/q/:token*',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ];
  },
};

export default nextConfig;
