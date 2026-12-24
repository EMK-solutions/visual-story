import type { NextConfig } from 'next';

/** A little more than the longest recording, 15 minutes: `MAX_RECORDING_SECONDS` in `src/lib/wav.ts`. */
const LARGEST_BODY_BYTES = 32 * 1024 * 1024;

const nextConfig: NextConfig = {
  transpilePackages: ['@visual-flow/db', '@visual-flow/story-core', '@visual-flow/story-maps'],
  // In every corner the badge of the dev server covers a part of the storyboard review: *Play*, the band, or the time in *Enlarge*.
  devIndicators: false,
  // `src/proxy.ts` sees every request. Next.js cuts a longer body off there, after 10 MB by default.
  experimental: { proxyClientMaxBodySize: LARGEST_BODY_BYTES, agentUpgrade: false },
  // `next dev` would write its own rules into an AGENTS.md of this app. The rules of this repository are kept by hand.
  agentRules: false,
};

export default nextConfig;
