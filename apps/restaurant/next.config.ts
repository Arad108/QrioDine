import type { NextConfig } from 'next';

const apiUrl = (process.env.API_URL ?? 'http://localhost:3103').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  transpilePackages: ['@qriodine/ui', '@qriodine/utils'],
  reactStrictMode: true,
  // The API answers on this app's own address, so its sign-in cookie is first-party.
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${apiUrl}/api/v1/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
