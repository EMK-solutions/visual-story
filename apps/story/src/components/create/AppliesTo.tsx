'use client';

import { useId } from 'react';
import type { NoteReach } from '@/lib/storyboard-notes';
import type { BoardReview } from './board-review';
import { reachLine } from './reach-words';
import type { FrameView, StoryboardView } from './storyboard-view';
import type { OpenNote } from './use-open-note';

export interface AppliesToProps {
  view: StoryboardView;
  frame: FrameView;
  note: OpenNote;
  review: BoardReview;
}

const REACHES: readonly { scope: NoteReach['scope']; label: string }[] = [
  { scope: 'frame', label: 'This frame' },
  { scope: 'scene', label: 'This scene' },
  { scope: 'story', label: 'Whole story' },
];

/** How far the note reaches, and which frames may change because of it. On an approved frame alone: how to reach others. */
export function AppliesTo({ view, frame, note, review }: AppliesToProps) {
  const id = useId();
  const { reach } = note.draft;
  const { text, isIdle } = reachLine(view, reach, review.isApproved);
  const isApproved = note.blocked === 'approved';
  const isFrameOff = reach.scope !== 'frame' && review.isApproved(frame.snapshotId);
  return (
    <div className="space-y-1">
      {isApproved && (
        <p id={`${id}-line`} className="text-xs text-slate-600">
          For a note on other frames, choose This scene or Whole story.
        </p>
      )}
      <p id={`${id}-name`} className="text-xs font-medium text-slate-700">
        Applies to
      </p>
      <div role="group" aria-labelledby={`${id}-name`} aria-describedby={isFrameOff ? `${id}-line ${id}-off` : `${id}-line`} className="flex overflow-hidden rounded-md border border-slate-300">
        {REACHES.map(({ scope, label }) => (
          <button
            key={scope}
            type="button"
            aria-pressed={reach.scope === scope}
            disabled={review.isLocked || (scope === 'frame' && isFrameOff)}
            onClick={() => note.setReach(scope)}
            className={`flex-1 px-1 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-50 ${reach.scope === scope ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {!isApproved && (
        <p id={`${id}-line`} className={`text-xs ${isIdle ? 'text-amber-800' : 'text-slate-600'}`}>
          {text}
        </p>
      )}
      {isFrameOff && (
        <p id={`${id}-off`} className="text-xs text-slate-600">
          Frame {frame.label} is approved, so the note cannot be on it alone.
        </p>
      )}
    </div>
  );
}
