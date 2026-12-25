import type { NextConfig } from 'next';

/** A little more than the longest recording, 15 minutes: `MAX_RECORDING_SECONDS` in `src/lib/wav.ts`. */
const LARGEST_BODY_BYTES = 32 * 1024 * 1024;

/** What the routes of a hosted site read from the disk: guides, examples and the stories of the player. The build finds only what is imported. */
const READ_FILES = ['./mixed/**/*', './gallery/free-scene-guide.md', './gallery/business/**/*', './use-cases/**/*', './frame-areas/**/*'];

const nextConfig: NextConfig = {
  outputFileTracingIncludes: { '/api/**': READ_FILES },
  // Data of a developer's machine, which no hosted route reads.
  outputFileTracingExcludes: { '/**': ['./storyboards/**/*', './test-runs/**/*', './hyperframes/**/*'] },
  transpilePackages: ['@visual-flow/db', '@visual-flow/story-core', '@visual-flow/story-maps'],
  // In every corner the badge of the dev server covers a part of the storyboard review: *Play*, the band, or the time in *Enlarge*.
  devIndicators: false,
  // `src/proxy.ts` sees every request. Next.js cuts a longer body off there, after 10 MB by default.
  experimental: { proxyClientMaxBodySize: LARGEST_BODY_BYTES, agentUpgrade: false },
  // `next dev` would write its own rules into an AGENTS.md of this app. The rules of this repository are kept by hand.
  agentRules: false,
};

export default nextConfig;
