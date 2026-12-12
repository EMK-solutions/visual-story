'use client';

import type { FrameReview } from './review';
import type { FrameComment as SavedComment, StripFrame } from './frame-strip';

interface FrameCommentBoxProps {
  /** The frame shown large: the comment is about this one. */
  frame: StripFrame;
  entry: FrameReview | undefined;
  /** The box's text: the unsaved draft, or the saved comment. */
  text: string;
  onText: (text: string) => void;
  onReview: (verdict: FrameReview['verdict'] | null, note: string) => void;
  onShowKey: () => void;
}

/**
 * One comment box for the frame shown large. The key snapshot is approved or
 * sent back here; an interim step only takes a comment, which does not block
 * its key snapshot's approval.
 */
export function FrameCommentBox({ frame, entry, text, onText, onReview, onShowKey }: FrameCommentBoxProps) {
  const isKey = !frame.step;
  const name = isKey ? `key snapshot ${frame.label}` : `step ${frame.label}`;
  const hasText = text.trim() !== '';
  const isChanged = text.trim() !== (entry?.note ?? '');
  const saveStep = () => onReview(hasText ? 'changes' : null, text);

  return (
    <div className="storyboard-controls no-print flex flex-wrap items-start gap-2">
      {isKey ? (
        <button type="button" onClick={() => onReview('approved', text)} className="rounded-md bg-emerald-700 px-3 py-1 text-sm text-white">
          Approve
        </button>
      ) : null}
      <textarea
        aria-label={`Comment on ${name}`}
        rows={1}
        value={text}
        onChange={(event) => onText(event.target.value.replace(/\s*\n\s*/g, ' '))}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
          event.preventDefault();
          if (hasText) onReview('changes', text);
        }}
        placeholder={`Comment on ${name}: what should change?`}
        className="field-sizing-content min-w-48 flex-1 resize-none rounded-md border border-slate-300 px-2 py-1 text-sm"
      />
      {isKey ? (
        <button type="button" onClick={() => onReview('changes', text)} className="rounded-md bg-amber-600 px-3 py-1 text-sm text-white">
          Needs changes
        </button>
      ) : (
        <>
          <button type="button" disabled={!isChanged} onClick={saveStep} className="rounded-md bg-amber-600 px-3 py-1 text-sm text-white disabled:opacity-40">
            Save comment
          </button>
          <button type="button" onClick={onShowKey} className="rounded-md px-3 py-1 text-sm text-slate-600 hover:text-slate-900">
            Back to key frame
          </button>
        </>
      )}
      {isKey && entry ? (
        <button type="button" onClick={() => onReview(null, '')} className="rounded-md px-3 py-1 text-sm text-slate-600">
          Clear
        </button>
      ) : null}
    </div>
  );
}

interface FrameCommentListProps {
  comments: SavedComment[];
  onShow: (frame: StripFrame) => void;
  /** Omitted on a read-only board. */
  onRemove?: (comment: SavedComment) => void;
}

/** Every saved comment on a key snapshot and its steps, so none hides behind a thumbnail. */
export function FrameCommentList({ comments, onShow, onRemove }: FrameCommentListProps) {
  if (comments.length === 0) return null;
  return (
    <ul data-testid="frame-comments" aria-label="Comments" className="flex flex-col gap-1 text-sm">
      {comments.map((comment) => (
        <li key={comment.frame.label} className="flex items-start gap-2 rounded-md bg-amber-50 px-2 py-1 text-amber-900">
          <button type="button" onClick={() => onShow(comment.frame)} className="min-w-0 flex-1 text-left hover:underline">
            <span className="mr-2 font-semibold">{comment.frame.label}</span>
            {comment.note}
          </button>
          {onRemove ? (
            <button
              type="button"
              aria-label={`Remove the comment on ${comment.frame.label}`}
              onClick={() => onRemove(comment)}
              className="no-print px-1 text-amber-700 hover:text-amber-950"
            >
              ✕
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
