import { StoryboardPrint } from '@/components/lab/StoryboardPrint';
import { StoryboardSheet } from '@/components/lab/StoryboardSheet';

interface StoryboardSearch {
  script?: string;
  set?: string;
  run?: string;
  steps?: string;
}

/**
 * Without a query: the storyboard of one saved script (`?script=<name>`), laid out
 * for printing. With `?set=<set>`: the contact sheet of that test set, read-only;
 * `&run=<text>` keeps the runs whose id contains the text; `&steps=1` adds a row of small
 * stills (interim steps, worst crossing) under each key still.
 */
export default async function StoryboardPage({ searchParams }: { searchParams: Promise<StoryboardSearch> }) {
  const { script, set, run, steps } = await searchParams;
  if (set) return <StoryboardSheet set={set} runFilter={run ?? ''} steps={steps === '1'} />;
  return <StoryboardPrint name={script ?? null} />;
}
