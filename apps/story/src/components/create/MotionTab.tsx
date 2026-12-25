'use client';

import { hintWords, type FrameView } from './storyboard-view';

export interface MotionTabProps {
  frame: FrameView;
  /** Plays the move into the frame. */
  onPlayMove: () => void;
  /** An animated draft: the move is the model's, without a hint. */
  isAnimated?: boolean;
}

/** The *Motion* tab: the hint of the move into the frame, what stays, and the move played. */
export function MotionTab({ frame, onPlayMove, isAnimated = false }: MotionTabProps) {
  if (frame.isFirst) return <p className="text-sm text-slate-600">Start of the story</p>;
  const { hint, keeps } = frame;
  return (
    <div className="space-y-2 text-sm text-slate-800">
      {isAnimated ? (
        <p>The move into this frame.</p>
      ) : hint === null ? (
        <p className="text-slate-600">No hint that reads: the player uses a plain move.</p>
      ) : (
        <p>
          <span className="font-semibold text-slate-900">{hintWords(hint)}</span> · {hint.text}
        </p>
      )}
      {keeps.length > 0 && <p className="text-xs text-slate-500">Stays: {keeps.join(', ')}</p>}
      <button type="button" onClick={onPlayMove} className="rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-700 hover:bg-slate-50">
        Play this move
      </button>
    </div>
  );
}
