'use client';

import { useEffect, useState } from 'react';
import { stopTime, type OutlineBeat, type Project } from '@visual-flow/story-core';
import { Stage } from '../Stage';
import { stepLetter, type FrameReview } from './review';

interface InterimSnapshotsProps {
  project: Project;
  /** `1.2`: the key snapshot these steps lead to. */
  label: string;
  beats: OutlineBeat[];
  lines: Record<string, string>;
  /** Saved notes by step (1-based). */
  notes: Record<number, FrameReview | undefined>;
  /** Folded open by the storyboard's "expand all". */
  expandAll: boolean;
  /** Set (non-empty note) or clear (empty) a step's note; omitted on a read-only board. */
  onNote?: (step: number, note: string) => void;
}

/**
 * The interim snapshots that animate towards one key snapshot, folded under it.
 * Reviewing them is optional: a note sends a step back without blocking the key snapshot's approval.
 */
export function InterimSnapshots({ project, label, beats, lines, notes, expandAll, onNote }: InterimSnapshotsProps) {
  const [open, setOpen] = useState(expandAll);
  useEffect(() => setOpen(expandAll), [expandAll]);
  const noted = Object.values(notes).filter(Boolean).length;

  return (
    <details
      data-testid="interim-snapshots"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="interim-snapshots ml-6 border-l-2 border-slate-200 pl-4"
    >
      <summary className="cursor-pointer text-sm text-slate-600">
        Interim snapshots ({beats.length}) leading to {label}
        {noted > 0 ? ` · ${noted} with notes` : ''}
      </summary>
      {open ? (
        <ol className="mt-3 flex flex-col gap-5">
          {beats.map((beat, index) => (
            <InterimSnapshot
              key={beat.beatId}
              project={project}
              label={`${label}${stepLetter(index + 1)}`}
              beat={beat}
              line={lines[beat.beatId] ?? ''}
              entry={notes[index + 1]}
              {...(onNote ? { onNote: (note: string) => onNote(index + 1, note) } : {})}
            />
          ))}
        </ol>
      ) : null}
    </details>
  );
}

interface InterimSnapshotProps {
  project: Project;
  label: string;
  beat: OutlineBeat;
  line: string;
  entry: FrameReview | undefined;
  onNote?: (note: string) => void;
}

function InterimSnapshot({ project, label, beat, line, entry, onNote }: InterimSnapshotProps) {
  const [note, setNote] = useState(entry?.note ?? '');
  return (
    <li data-testid="interim-snapshot" className="flex flex-col gap-2">
      <p className="text-sm text-slate-700">
        <span className="mr-2 font-semibold text-slate-400">{label}</span>
        {line}
      </p>
      <div className="overflow-hidden rounded-md">
        <Stage project={project} timeSeconds={stopTime(beat)} wholeText />
      </div>
      {onNote ? (
        <div className="no-print flex flex-wrap items-center gap-2">
          <input
            aria-label={`Note for interim snapshot ${label}`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && note.trim()) onNote(note);
            }}
            placeholder="Optional: what should change in this step?"
            className="min-w-48 flex-1 rounded-md border border-slate-300 px-2 py-1 text-sm"
          />
          <button type="button" disabled={!note.trim()} onClick={() => onNote(note)} className="rounded-md bg-amber-600 px-3 py-1 text-sm text-white disabled:opacity-40">
            Add note
          </button>
          {entry ? (
            <button
              type="button"
              onClick={() => {
                setNote('');
                onNote('');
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
    </li>
  );
}
