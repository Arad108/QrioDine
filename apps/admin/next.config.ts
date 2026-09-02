import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@qriodine/ui', '@qriodine/utils'],
  reactStrictMode: true,
};

export default nextConfig;
