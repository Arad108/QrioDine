import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@qriodine/ui', '@qriodine/types', '@qriodine/utils'],
  reactStrictMode: true,
};

export default nextConfig;
