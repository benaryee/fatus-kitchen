import type { NextConfig } from 'next';
const config: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@fatu/domain'],
  images: { formats: ['image/avif', 'image/webp'] },
};
export default config;
