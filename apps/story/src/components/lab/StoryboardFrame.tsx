'use client';

import { useState, type ReactNode } from 'react';
import type { FrameReview, SectionStatus } from './review';

interface StoryboardFrameProps {
  /** `1.2`: section and key snapshot number. */
  label: string;
  line: string;
  joined: boolean;
  status: SectionStatus;
  entry: FrameReview | undefined;
  /** Builds an entry for this frame; omitted on a read-only board. */
  onReview?: (verdict: FrameReview['verdict'] | null, note: string) => void;
  /** The still itself. */
  children: ReactNode;
  /** Shown under the controls, such as the interim snapshots leading here. */
  after?: ReactNode;
}

export const STATUS_LOOK: Record<SectionStatus | 'partial', { label: string; className: string }> = {
  unreviewed: { label: 'Not reviewed', className: 'bg-slate-100 text-slate-600' },
  partial: { label: 'Partly reviewed', className: 'bg-slate-100 text-slate-700' },
  approved: { label: 'Approved', className: 'bg-emerald-100 text-emerald-800' },
  changes: { label: 'Needs changes', className: 'bg-amber-100 text-amber-800' },
  changed: { label: 'Changed since review', className: 'bg-sky-100 text-sky-800' },
};

/** One key snapshot: its line, its still, and its own approval or change request. */
export function StoryboardFrame({ label, line, joined, status, entry, onReview, children, after }: StoryboardFrameProps) {
  const [note, setNote] = useState(entry?.note ?? '');
  const look = STATUS_LOOK[status];

  return (
    <li data-testid="storyboard-frame" data-status={status} className="storyboard-frame flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-2">
        <p className="min-w-0 flex-1 text-sm text-slate-800">
          <span className="mr-2 font-semibold text-slate-500">{label}</span>
          {line}
          {joined ? <span className="text-slate-400"> (kept from the last section)</span> : null}
        </p>
        <span className={`rounded-full px-2 py-0.5 text-xs ${look.className}`}>{look.label}</span>
      </div>
      <div className="storyboard-still overflow-hidden rounded-md">{children}</div>
      {onReview ? (
        <div className="storyboard-controls no-print flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => onReview('approved', note)} className="rounded-md bg-emerald-700 px-3 py-1 text-sm text-white">
            Approve
          </button>
          <input
            aria-label={`Note for key snapshot ${label}`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && note.trim()) onReview('changes', note);
            }}
            placeholder="What should change in this key snapshot?"
            className="min-w-48 flex-1 rounded-md border border-slate-300 px-2 py-1 text-sm"
          />
          <button type="button" onClick={() => onReview('changes', note)} className="rounded-md bg-amber-600 px-3 py-1 text-sm text-white">
            Needs changes
          </button>
          {entry ? (
            <button
              type="button"
              onClick={() => {
                setNote('');
                onReview(null, '');
              }}
              className="rounded-md px-3 py-1 text-sm text-slate-600"
            >
              Clear
            </button>
          ) : null}
        </div>
      ) : entry?.note ? (
        <p className="text-xs text-amber-800">Change: {entry.note}</p>
      ) : null}
      {after}
    </li>
  );
}
