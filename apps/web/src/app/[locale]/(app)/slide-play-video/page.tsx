/**
 * Video player page — lazy-loads Remotion for video preview/export.
 *
 * This route is separate from the main slide-play page so that Remotion's
 * heavy bundle (~200KB+) is only loaded when the user explicitly wants
 * video preview. Nothing outside this route imports Remotion.
 */

import { setRequestLocale } from 'next-intl/server';
import { VideoPlayerLoader } from '@/components/slide-play-video/VideoPlayerLoader';

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function SlidePlayVideoPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);

  return <VideoPlayerLoader />;
}
