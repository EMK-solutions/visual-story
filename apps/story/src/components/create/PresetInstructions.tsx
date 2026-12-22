'use client';

import { useState } from 'react';
import { TEXT_BUTTON } from './option-card';
import { PresetTextEditor } from './PresetTextEditor';

export interface PresetInstructionsProps {
  kind: 'style' | 'pace';
  presetTitle: string;
  /** null while loading or after an error. */
  presetText: string | null;
  ownText: string | undefined;
  loadError: string | null;
  onChange: (text: string | undefined) => void;
}

const LABELS = { style: 'Style instructions', pace: 'Pace instructions' } as const;

/** The way to a preset's instructions, for an author who wants to change them. It stays open when the preset changes, so an author can read them one after the other. */
export function PresetInstructions({ kind, ...editor }: PresetInstructionsProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen((open) => !open)} className={TEXT_BUTTON}>
        {`Edit the ${kind} instructions`}
      </button>
      {isOpen ? <PresetTextEditor key={editor.presetTitle} label={LABELS[kind]} {...editor} /> : null}
    </>
  );
}
