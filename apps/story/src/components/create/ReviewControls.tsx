'use client';

import { formatElapsed } from './create-outcome';
import { ReviewTimeline } from './ReviewTimeline';
import type { ReviewPlayback } from './use-review-playback';

export interface ReviewControlsProps {
  playback: ReviewPlayback;
  /** Each frame's label and title, for the dots of the time line. */
  labels: ReadonlyMap<string, string>;
}

const ARROW = 'rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-700 hover:bg-slate-50';

/** The row under the picture: play or pause, a frame back or on, the time line and the time. */
export function ReviewControls({ playback, labels }: ReviewControlsProps) {
  const { stops, frameId, timeSeconds, durationSeconds, status, isReady, pick, step, toggle } = playback;
  return (
    <div className="flex h-9 shrink-0 items-center gap-3">
      <button type="button" disabled={!isReady} onClick={toggle} className="w-20 rounded-md border border-slate-900 bg-slate-900 py-1 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50">
        {status === 'playing' ? 'Pause' : 'Play'}
      </button>
      <button type="button" aria-label="Previous frame" onClick={() => step(-1)} className={ARROW}>
        <span aria-hidden>‹</span>
      </button>
      <button type="button" aria-label="Next frame" onClick={() => step(1)} className={ARROW}>
        <span aria-hidden>›</span>
      </button>
      <ReviewTimeline stops={stops} labels={labels} frameId={frameId} timeSeconds={timeSeconds} durationSeconds={durationSeconds} onPick={pick} />
      <span className="text-sm text-slate-600 tabular-nums">
        {formatElapsed(timeSeconds)} / {formatElapsed(durationSeconds)}
      </span>
    </div>
  );
}
