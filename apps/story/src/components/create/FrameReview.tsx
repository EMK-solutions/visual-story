'use client';

import { useState } from 'react';
import type { BoardReview } from './board-review';
import { NoteBox } from './NoteBox';

export interface FrameReviewProps {
  frameId: string;
  /** '1.2'. */
  label: string;
  review: BoardReview;
}

const BUTTON = 'rounded-md border border-slate-300 px-2 py-0.5 text-xs disabled:cursor-not-allowed disabled:opacity-50';

/** A key frame is approved or has a note, never both. */
export function FrameReview({ frameId, label, review }: FrameReviewProps) {
  const [isOpen, setOpen] = useState(false);
  const place = { scope: 'frame', target: frameId } as const;
  const note = review.noteText(place);
  const hasNote = note !== '';
  const approved = review.isApproved(frameId);
  const isBoxOpen = !approved && (isOpen || hasNote);
  const removeNote = () => {
    review.setNote(place, '');
    setOpen(false);
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={approved}
          disabled={hasNote || review.isLocked}
          onClick={() => review.setApproved(frameId, !approved)}
          className={`${BUTTON} ${approved ? 'bg-emerald-700 text-white' : 'text-slate-700 hover:bg-slate-50'}`}
        >
          Approve
        </button>
        {approved && <span className="text-xs font-medium text-emerald-700">✓ Approved</span>}
        {!approved && (
          <button type="button" aria-expanded={isBoxOpen} disabled={review.isLocked} onClick={() => setOpen(!isOpen)} className={`${BUTTON} text-slate-700 hover:bg-slate-50`}>
            Note
          </button>
        )}
      </div>
      {hasNote && <p className="text-xs text-slate-500">Remove the note to approve this frame.</p>}
      {isBoxOpen && (
        <div className="space-y-1">
          <NoteBox label={`Note on frame ${label}`} value={note} onChange={(text) => review.setNote(place, text)} disabled={review.isLocked} />
          {hasNote && (
            <button type="button" disabled={review.isLocked} onClick={removeNote} className={`${BUTTON} text-slate-700 hover:bg-slate-50`}>
              Remove note
            </button>
          )}
        </div>
      )}
    </div>
  );
}
