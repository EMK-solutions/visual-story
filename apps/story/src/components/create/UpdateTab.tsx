'use client';

import type { NoteOutcome, ReportNote, UpdateReport } from './update-report';

export interface UpdateTabProps {
  basedOn: string;
  report: UpdateReport | null;
  isStill: boolean;
  onOpen: (frameId: string) => void;
  onClose: () => void;
}

const COLOURS: Readonly<Record<NoteOutcome, string>> = {
  'not-applied': 'text-amber-800',
  partly: 'text-amber-800',
  check: 'text-sky-800',
  applied: 'text-emerald-700',
};

const ROW = 'flex w-full flex-col rounded-md border border-slate-200 px-2 py-1 text-left text-sm';
const CHECK_LINE = 'Check means that the part came back exactly as it was. The change may be beside it: look and decide.';

/** A note that opens its frame; a plain box when the frame is not in this version. */
function NoteRow({ note, onOpen }: { note: ReportNote; onOpen: (frameId: string) => void }) {
  const { frameId } = note;
  const words = (
    <>
      <span className="text-xs text-slate-500">{note.where}</span>
      <span className="break-words text-slate-800">{note.text}</span>
      <span className={`break-words text-xs font-medium ${COLOURS[note.outcome]}`}>{note.words}</span>
    </>
  );
  if (frameId === null) return <div className={ROW}>{words}</div>;
  return (
    <button type="button" onClick={() => onOpen(frameId)} className={`${ROW} hover:bg-slate-50`}>
      {words}
    </button>
  );
}

function Report({ report, onOpen }: { report: UpdateReport; onOpen: (frameId: string) => void }) {
  return (
    <>
      <p className="text-slate-600">{report.counts}</p>
      {report.notes.some((note) => note.outcome === 'check') && <p className="text-xs text-slate-600">{CHECK_LINE}</p>}
      <ol aria-label="Notes of this update" className="space-y-1">
        {report.notes.map((note) => (
          <li key={note.id}>
            <NoteRow note={note} onOpen={onOpen} />
          </li>
        ))}
      </ol>
      {report.stayed !== null && <p className="text-xs text-slate-600">{report.stayed}</p>}
    </>
  );
}

/** What the update did: each note's outcome, and what stayed fixed. */
export function UpdateTab({ basedOn, report, isStill, onOpen, onClose }: UpdateTabProps) {
  if (!isStill) return <p className="text-sm text-slate-600">Pause to read what the update did.</p>;
  return (
    <div className="space-y-3 text-sm">
      <h3 className="font-semibold text-slate-900">Update of {basedOn}</h3>
      {report === null ? <p className="text-slate-600">No record of the notes of this update.</p> : <Report report={report} onOpen={onOpen} />}
      <button type="button" onClick={onClose} className="rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-700 hover:bg-slate-50">
        Got it
      </button>
    </div>
  );
}
