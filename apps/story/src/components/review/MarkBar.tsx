'use client';

import { useEffect, useRef, useState } from 'react';
import { FRAME_VERDICTS, type FrameMarkState, type FrameVerdict } from '@/lib/key-frame-types';

const LABELS: Record<FrameVerdict, string> = { best: 'Best', good: 'Good', fix: 'Fix', bad: 'Bad' };

interface Props {
  state: FrameMarkState;
  /** The note saved with the current mark. */
  savedNote: string;
  /** Goes up by one each time the page asks for the note (key N). */
  noteSignal: number;
  onMark: (verdict: FrameVerdict | null, note: string) => void;
}

/** Best, Good, Fix, Bad and a note, under the selected frame. */
export function MarkBar({ state, savedNote, noteSignal, onMark }: Props) {
  const verdict = (FRAME_VERDICTS as readonly string[]).includes(state) ? (state as FrameVerdict) : null;
  const [note, setNote] = useState(savedNote);
  const [noteOpen, setNoteOpen] = useState(savedNote !== '');
  const area = useRef<HTMLTextAreaElement | null>(null);
  const lastSignal = useRef(noteSignal);
  useEffect(() => {
    if (noteSignal === lastSignal.current) return;
    lastSignal.current = noteSignal;
    setNoteOpen(true);
    queueMicrotask(() => area.current?.focus());
  }, [noteSignal]);
  const saveNote = () => {
    if (verdict && note !== savedNote) onMark(verdict, note);
  };
  const choose = (next: FrameVerdict) => (next === verdict ? onMark(null, '') : onMark(next, note));
  return (
    <div data-testid="mark-bar" className="flex flex-col gap-1 px-1 pb-1" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
      <div className="flex flex-wrap gap-1">
        {FRAME_VERDICTS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={verdict === item}
            className={`rounded px-2 py-0.5 text-xs font-medium ring-1 ring-slate-300 ${verdict === item ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'}`}
            onClick={() => choose(item)}
          >
            {LABELS[item]}
          </button>
        ))}
        <button type="button" className="rounded px-2 py-0.5 text-xs text-slate-600 ring-1 ring-slate-300 hover:bg-slate-100" onClick={() => setNoteOpen((open) => !open)}>
          Note
        </button>
      </div>
      {state === 'changed' ? <p className="text-[11px] text-slate-500">changed since marked</p> : null}
      {noteOpen ? (
        <textarea
          ref={area}
          aria-label="Note"
          rows={2}
          value={note}
          placeholder={verdict ? 'Note' : 'Note (saved with the next mark)'}
          className="w-full rounded border border-slate-300 p-1 text-xs"
          onChange={(event) => setNote(event.target.value)}
          onBlur={saveNote}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) saveNote();
          }}
        />
      ) : null}
    </div>
  );
}
