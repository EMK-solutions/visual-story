import { StoryboardPrint } from '@/components/lab/StoryboardPrint';

/** The storyboard of one saved script, laid out for printing or saving as PDF. */
export default async function StoryboardPage({ searchParams }: { searchParams: Promise<{ script?: string }> }) {
  const { script } = await searchParams;
  return <StoryboardPrint name={script ?? null} />;
}
