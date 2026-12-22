'use client';

import { useRef, useState } from 'react';
import { PART_TEXT_LIMIT } from '@/lib/guide-presets';

export interface PresetTextEditorProps {
  /** 'Style instructions' | 'Pace instructions' */
  label: string;
  /** 'Business presentation' */
  presetTitle: string;
  /** From /api/storyboard-presets; null while loading or after an error. */
  presetText: string | null;
  /** The doc's text. */
  ownText: string | undefined;
  loadError: string | null;
  onChange: (text: string | undefined) => void;
}

/** The editable instructions of a style or pace preset. Key it by preset id so a switch starts fresh. */
export function PresetTextEditor({ label, presetTitle, presetText, ownText, loadError, onChange }: PresetTextEditorProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(ownText ?? presetText ?? '');
  const isWaiting = presetText === null && ownText === undefined;

  // The preset text arrives after the first render: take it as the draft until the author edits.
  const [hasEdited, setHasEdited] = useState(false);
  const shown = !hasEdited && ownText === undefined && presetText !== null ? presetText : draft;

  const isBlank = shown.trim() === '';

  const edit = (text: string) => {
    setHasEdited(true);
    setDraft(text);
    onChange(text.trim() === '' || text.trim() === presetText?.trim() ? undefined : text);
  };
  const reset = () => {
    setHasEdited(true);
    setDraft(presetText ?? '');
    onChange(undefined);
    // The button is disabled now and would lose the focus.
    field.current?.focus();
  };

  return (
    <div className="flex flex-col gap-1 text-xs text-slate-700">
      <div className="flex items-center justify-between">
        <span className="font-medium">{ownText === undefined ? `${label} · as in ${presetTitle}` : `${label} · Custom (from ${presetTitle})`}</span>
        <span className="text-slate-500">{`${shown.length} / ${PART_TEXT_LIMIT}`}</span>
      </div>
      <textarea
        ref={field}
        aria-label={label}
        value={shown}
        rows={12}
        maxLength={PART_TEXT_LIMIT}
        disabled={isWaiting}
        onChange={(event) => edit(event.target.value)}
        className="rounded-md border border-slate-300 px-2 py-1 font-mono text-xs"
      />
      {isWaiting ? <p className="text-slate-500">{loadError ?? 'Loading the instructions…'}</p> : null}
      {!isWaiting && isBlank ? <p className="text-slate-500">{"Empty: the preset's own instructions are used."}</p> : null}
      <button type="button" onClick={reset} disabled={ownText === undefined} className="w-fit rounded-md border border-slate-300 px-2 py-1 disabled:opacity-40">
        Reset
      </button>
    </div>
  );
}
