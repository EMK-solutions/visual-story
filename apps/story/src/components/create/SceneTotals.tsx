'use client';

import { useMemo } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { storyboardPlan, storyboardTotals } from '@/lib/storyboard-scenes';
import { MAX_SCRIPT_WORDS } from '@/lib/narration';
import { formatDuration, plural } from './scene-list';

export function SceneTotals({ scenes }: { scenes: StoryboardScene[] }) {
  const totals = useMemo(() => storyboardTotals(scenes), [scenes]);
  const problems = useMemo(() => (scenes.length > 0 ? storyboardPlan(scenes).problems : []), [scenes]);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-slate-600">{`${totals.scenes} ${totals.scenes === 1 ? 'scene' : 'scenes'} · ${plural(totals.words, 'word')} · ${formatDuration(totals.seconds)}`}</p>
      {totals.isOverVoiceLimit ? (
        <p role="note" className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
          {`${totals.words} words: a generated voice takes at most ${MAX_SCRIPT_WORDS}. The storyboard can still be made.`}
        </p>
      ) : null}
      {problems.length > 0 ? (
        <div role="note" className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
          <p className="font-semibold">Check the words</p>
          <ul className="list-disc pl-4">
            {problems.map((problem, index) => (
              <li key={index}>{problem}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
