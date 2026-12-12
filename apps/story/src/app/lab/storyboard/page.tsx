import { StoryboardPrint } from '@/components/lab/StoryboardPrint';
import { StoryboardSheet } from '@/components/lab/StoryboardSheet';

interface StoryboardSearch {
  script?: string;
  set?: string;
  run?: string;
}

/**
 * Without a query: the storyboard of one saved script (`?script=<name>`), laid out
 * for printing. With `?set=<set>`: the contact sheet of that test set, read-only;
 * `&run=<text>` keeps the runs whose id contains the text.
 */
export default async function StoryboardPage({ searchParams }: { searchParams: Promise<StoryboardSearch> }) {
  const { script, set, run } = await searchParams;
  if (set) return <StoryboardSheet set={set} runFilter={run ?? ''} />;
  return <StoryboardPrint name={script ?? null} />;
}
