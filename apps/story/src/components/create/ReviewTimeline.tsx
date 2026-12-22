'use client';

import type { ReviewStop } from './review-time';
import { SPACE_PLAYS } from './use-review-keys';

export interface ReviewTimelineProps {
  stops: readonly ReviewStop[];
  /** Each frame's label and title: '1.2 A parcel leaves the shelf'. */
  labels: ReadonlyMap<string, string>;
  frameId: string | null;
  timeSeconds: number;
  durationSeconds: number;
  onPick: (frameId: string) => void;
}

/** The story as a line with one dot per key frame. By keyboard the arrows and the band of frames do what the dots do. */
export function ReviewTimeline({ stops, labels, frameId, timeSeconds, durationSeconds, onPick }: ReviewTimelineProps) {
  const share = (seconds: number): string => `${durationSeconds > 0 ? Math.min(100, (100 * seconds) / durationSeconds) : 0}%`;
  return (
    <div role="group" aria-label="Time line" className="relative h-6 flex-1">
      <div aria-hidden className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-slate-300">
        <div className="h-full rounded-full bg-blue-600" style={{ width: share(timeSeconds) }} />
      </div>
      {stops.map((stop) => {
        const isCurrent = stop.frameId === frameId;
        const label = labels.get(stop.frameId) ?? '';
        return (
          <button
            key={stop.frameId}
            type="button"
            {...SPACE_PLAYS}
            tabIndex={-1}
            aria-label={`Go to frame ${label}`}
            aria-current={isCurrent ? 'true' : undefined}
            title={label}
            onClick={() => onPick(stop.frameId)}
            style={{ left: share(stop.startSeconds) }}
            className={`absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${isCurrent ? 'border-blue-600 bg-blue-600' : 'border-slate-400 bg-white hover:border-slate-900'}`}
          />
        );
      })}
    </div>
  );
}
