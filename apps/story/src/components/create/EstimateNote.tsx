'use client';

import type { StoryboardMode } from '@/lib/storyboard-doc';
import { estimateWords } from '@/lib/storyboard-estimate';
import type { EstimatesState } from './use-estimates';

export interface EstimateNoteProps {
  estimates: EstimatesState;
  mode: StoryboardMode;
}

const LINE = 'text-sm text-slate-600';

/** About how long a create action takes and what it costs; the most it can be, and where the numbers come from, on request. */
export function EstimateNote({ estimates, mode }: EstimateNoteProps) {
  if (estimates.status === 'loading') return <p className={LINE}>Estimating…</p>;
  if (estimates.status === 'failed') return <p className={LINE}>{estimates.message}</p>;
  if (estimates.answer.estimates === null) return null;
  const { short, more } = estimateWords(estimates.answer.estimates[mode]);
  return (
    <div className="flex flex-col gap-1">
      <p className={LINE}>{short}</p>
      {more.length === 0 ? null : (
        <details className="text-[13px] text-slate-600">
          <summary className="w-fit cursor-pointer">About this estimate</summary>
          {more.map((line) => (
            <p key={line} className="mt-1">
              {line}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}
