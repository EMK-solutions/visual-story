import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@visual-flow/story-core', '@visual-flow/story-maps'],
  // At the bottom left the badge of the dev server covers *Play* and the band of the storyboard review.
  devIndicators: { position: 'bottom-right' },
};

export default nextConfig;
