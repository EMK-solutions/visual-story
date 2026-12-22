'use client';

import { useMemo } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { storyboardTotals } from '@/lib/storyboard-scenes';
import { MAX_SCRIPT_WORDS } from '@/lib/narration';
import { formatDuration, plural } from './scene-list';

/** The length of the whole story, and a note when it is too long for a generated voice. */
export function SceneTotals({ scenes }: { scenes: StoryboardScene[] }) {
  const totals = useMemo(() => storyboardTotals(scenes), [scenes]);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[13px] text-slate-600">{`${plural(totals.scenes, 'scene')} · ${plural(totals.words, 'word')} · about ${formatDuration(totals.seconds)}`}</p>
      {totals.isOverVoiceLimit ? (
        <p role="note" className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
          {`${totals.words} words: a generated voice takes at most ${MAX_SCRIPT_WORDS}. The storyboard can still be made.`}
        </p>
      ) : null}
    </div>
  );
}
