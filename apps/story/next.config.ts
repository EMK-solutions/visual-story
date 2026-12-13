import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@visual-flow/story-core', '@visual-flow/story-maps'],
};

export default nextConfig;
