/**
 * VideoPlayerLoader — client boundary that lazy-loads the Remotion player.
 *
 * `next/dynamic` with `ssr: false` is only allowed in Client Components,
 * so the dynamic import lives here instead of in the /slide-play-video page.
 */

'use client';

import dynamic from 'next/dynamic';

const VideoPlayerClient = dynamic(
  () => import('./VideoPlayerClient').then((m) => m.VideoPlayerClient),
  { ssr: false, loading: () => <VideoPlayerSkeleton /> },
);

export function VideoPlayerLoader() {
  return <VideoPlayerClient />;
}

function VideoPlayerSkeleton() {
  return (
    <div className="flex items-center justify-center h-[calc(100vh-4rem)] bg-black">
      <div className="text-white/40 text-sm animate-pulse">Loading video player...</div>
    </div>
  );
}
