import type { NextConfig } from 'next';

/** A little more than the longest recording, 15 minutes: `MAX_RECORDING_SECONDS` in `src/lib/wav.ts`. */
const LARGEST_BODY_BYTES = 32 * 1024 * 1024;

/** What the routes of a hosted site read from the disk: guides, examples and the stories of the player. The build finds only what is imported. */
const READ_FILES = ['./mixed/**/*', './gallery/free-scene-guide.md', './gallery/business/**/*', './use-cases/**/*', './frame-areas/**/*'];

/** No other site can put the button *Allow* into a frame, and the id of a request does not leak in the `Referer`. */
const UNFRAMED = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
];

const nextConfig: NextConfig = {
  headers: async () => ['/oauth/:path*', '/connect'].map((source) => ({ source, headers: UNFRAMED })),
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
