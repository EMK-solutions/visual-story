'use client';

import { NOTE_TEXT_LIMIT } from '@/lib/storyboard-doc';
import { LimitedField } from './LimitedField';

export interface NoteBoxProps {
  /** The box's name: `Note on frame 1.2`, `Note on the story`, … */
  label: string;
  value: string;
  onChange: (text: string) => void;
  disabled: boolean;
}

const FIELD = 'rounded-md border border-slate-300 px-2 py-1 text-sm font-normal text-slate-900 disabled:bg-slate-50 disabled:text-slate-500';

/** One note of the author; blank text removes it. */
export function NoteBox({ label, value, onChange, disabled }: NoteBoxProps) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
      {label}
      <LimitedField
        kind="textarea"
        label={label}
        className={FIELD}
        rows={2}
        limit={NOTE_TEXT_LIMIT}
        placeholder="What should change?"
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
    </label>
  );
}
