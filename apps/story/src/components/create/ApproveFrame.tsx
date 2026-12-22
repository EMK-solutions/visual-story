'use client';

import type { BoardReview } from './board-review';
import type { FrameView } from './storyboard-view';

export interface ApproveFrameProps {
  frame: FrameView;
  review: BoardReview;
  /** After the approval was given or taken back, which can replace the button pressed. */
  onChange?: (isApproved: boolean) => void;
}

/** The approval of the frame shown: a key frame is approved or has notes of its own, never both. */
export function ApproveFrame({ frame, review, onChange }: ApproveFrameProps) {
  const id = frame.snapshotId;
  const isApproved = review.isApproved(id);
  const notes = review.noteCount({ scope: 'frame', target: id });
  // An approval can always be taken back, whatever notes the frame has.
  const isBlocked = !isApproved && notes > 0;
  const onClick = () => {
    review.setApproved(id, !isApproved);
    onChange?.(!isApproved);
  };
  return (
    <div className="space-y-2">
      {isApproved && <p className="text-sm font-medium text-emerald-700">✓ Approved. An update cannot change this frame.</p>}
      <button
        type="button"
        data-approval=""
        disabled={review.isLocked || isBlocked}
        onClick={onClick}
        className="rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isApproved ? 'Take back approval' : 'Approve frame'}
      </button>
      {isBlocked && <p className="text-xs text-slate-500">Remove the {notes === 1 ? 'note' : `${notes} notes`} to approve this frame.</p>}
    </div>
  );
}
