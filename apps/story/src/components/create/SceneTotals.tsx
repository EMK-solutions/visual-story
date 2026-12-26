'use client';

import { useMemo } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { storyboardTotals } from '@/lib/storyboard-scenes';
import { formatDuration, plural } from './scene-list';

export interface SceneTotalsProps {
  scenes: StoryboardScene[];
  /** The sum of the times shown; left out: as long as the words take. */
  seconds?: number;
}

/** The length of the whole story. */
export function SceneTotals({ scenes, seconds }: SceneTotalsProps) {
  const totals = useMemo(() => storyboardTotals(scenes), [scenes]);
  return <p className="text-[13px] text-slate-600">{`${plural(totals.scenes, 'scene')} · ${plural(totals.words, 'word')} · about ${formatDuration(seconds ?? totals.seconds)}`}</p>;
}
