'use client';

import { roundEstimateSeconds } from '@/lib/storyboard-estimate';
import { formatElapsed } from './create-outcome';

export interface RunNowProps {
  words: string;
  /** Null: no clock. */
  seconds: number | null;
  /** About how long the step takes, when known. */
  estimateSeconds?: number | null;
}

/** The current step of a run: spinner, words, clock. The parent lays the three out. */
export function RunNow({ words, seconds, estimateSeconds = null }: RunNowProps) {
  return (
    <>
      <span aria-hidden className="size-3 shrink-0 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700 motion-reduce:animate-none" />
      <span role="status">{words}</span>
      {/* Outside the live region: else it is read out each second. */}
      {seconds !== null && (
        <span className="whitespace-nowrap tabular-nums">
          {formatElapsed(seconds)}
          {estimateSeconds === null ? '' : ` (about ${formatElapsed(roundEstimateSeconds(estimateSeconds))})`}
        </span>
      )}
    </>
  );
}
