import { GalleryPage } from '@/components/lab/gallery/GalleryPage';

/** The pattern gallery: versions of one short story side by side, marked good, fix or bad. `?pattern=<id>` picks the pattern. */
export default async function GalleryRoute({ searchParams }: { searchParams: Promise<{ pattern?: string }> }) {
  const { pattern } = await searchParams;
  return <GalleryPage patternId={pattern ?? null} />;
}
