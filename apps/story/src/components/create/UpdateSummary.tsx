'use client';

import { useId } from 'react';
import { useVersionName } from './version-name-context';
import type { SummaryNote, UpdateSummary as UpdateSummaryData } from './update-summary';

export interface UpdateSummaryProps {
  summary: UpdateSummaryData;
  versionId: string;
  isLocked: boolean;
  onStart: () => void;
}

function Notes({ notes }: { notes: readonly SummaryNote[] }) {
  return (
    // Focusable, so that a long list can be scrolled by keys.
    <div tabIndex={0} className="max-h-60 overflow-y-auto">
      <ol aria-label="Notes sent" className="space-y-1.5">
        {notes.map(({ id, where, text, warning }) => (
          <li key={id} className="break-words">
            <span className="block text-xs text-slate-500">{where}</span>
            <span className="block text-slate-800">{text}</span>
            {warning !== null && <span className="block text-xs text-amber-800">{warning}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** What an update would send and may change; *Start update* is the one confirm of the paid run. */
export function UpdateSummary({ summary, versionId, isLocked, onStart }: UpdateSummaryProps) {
  const nameOf = useVersionName();
  const reasonId = useId();
  const { notes, earlier, mayChange, approved, stays, reason } = summary;
  return (
    <section aria-label="Update" className="space-y-2 text-sm">
      <h3 className="font-semibold text-slate-900">Notes on {nameOf(versionId)}</h3>
      {notes.length > 0 && <Notes notes={notes} />}
      {[earlier, mayChange, approved, stays].map((line) => line !== null && <p key={line} className="text-slate-700">{line}</p>)}
      {reason !== null && (
        <p id={reasonId} className="text-amber-800">
          {reason}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={reason !== null || isLocked}
          aria-describedby={reason === null ? undefined : reasonId}
          onClick={onStart}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Start update
        </button>
        <span className="text-xs text-slate-500">Starting it is a paid model run.</span>
      </div>
    </section>
  );
}
