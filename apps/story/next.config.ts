import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@visual-flow/story-core', '@visual-flow/story-maps'],
  // In every corner the badge of the dev server covers a part of the storyboard review: *Play*, the band, or the time in *Enlarge*.
  devIndicators: false,
};

export default nextConfig;
