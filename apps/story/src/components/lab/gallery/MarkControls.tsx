'use client';

import { useState } from 'react';
import { VERDICTS, type Mark, type MarksFile, type Verdict } from '@/lib/gallery-types';
import { postMarkChange } from './gallery-api';
import { VERDICT_COLOUR, VERDICT_LABEL } from './gallery-view';

interface MarkControlsProps {
  patternId: string;
  versionId: string;
  mark: Mark | undefined;
  isBest: boolean;
  onMarks: (marks: MarksFile) => void;
}

/** Good / fix / bad with a note, Save and Clear, and the Best toggle of one version. */
export function MarkControls({ patternId, versionId, mark, isBest, onMarks }: MarkControlsProps) {
  const [verdict, setVerdict] = useState<Verdict | null>(mark?.verdict ?? null);
  const [note, setNote] = useState(mark?.note ?? '');
  const [status, setStatus] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  async function send(change: Parameters<typeof postMarkChange>[0], done: string) {
    setIsBusy(true);
    try {
      onMarks(await postMarkChange(change));
      setStatus({ kind: 'saved', text: done });
      setTimeout(() => setStatus((current) => (current?.text === done ? null : current)), 2500);
    } catch (error) {
      setStatus({ kind: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setIsBusy(false);
    }
  }

  const clear = async () => {
    await send({ patternId, versionId, verdict: null, note: '' }, 'Cleared');
    setVerdict(null);
    setNote('');
  };

  return (
    <div className="flex flex-wrap items-start gap-2">
      <div role="group" aria-label="Verdict" className="flex gap-1">
        {VERDICTS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={verdict === item}
            onClick={() => setVerdict(item)}
            className={`rounded-md border px-3 py-1 text-sm ${verdict === item ? `${VERDICT_COLOUR[item]} border-transparent text-white` : 'border-slate-300 bg-white text-slate-700'}`}
          >
            {VERDICT_LABEL[item]}
          </button>
        ))}
      </div>
      <textarea
        aria-label="Note"
        rows={1}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="What works, what to change?"
        className="field-sizing-content min-w-64 flex-1 resize-none rounded-md border border-slate-300 px-2 py-1 text-sm"
      />
      <button
        type="button"
        disabled={verdict === null || isBusy}
        onClick={() => void send({ patternId, versionId, verdict, note }, 'Saved')}
        className="rounded-md bg-slate-900 px-3 py-1 text-sm text-white disabled:opacity-40"
      >
        Save
      </button>
      <button type="button" disabled={!mark || isBusy} onClick={() => void clear()} className="rounded-md bg-white px-3 py-1 text-sm text-slate-700 disabled:opacity-40">
        Clear
      </button>
      <button
        type="button"
        aria-pressed={isBest}
        disabled={isBusy}
        onClick={() => void send({ patternId, best: isBest ? null : versionId }, isBest ? 'Best removed' : 'Saved as best')}
        className={`rounded-md border px-3 py-1 text-sm ${isBest ? 'border-amber-500 bg-amber-100 text-amber-900' : 'border-slate-300 bg-white text-slate-700'}`}
      >
        {isBest ? '★ Best' : '☆ Best'}
      </button>
      {status ? (
        <span role="status" className={`self-center text-sm ${status.kind === 'error' ? 'text-red-700' : 'text-emerald-700'}`}>
          {status.text}
        </span>
      ) : null}
    </div>
  );
}
