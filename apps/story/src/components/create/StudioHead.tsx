'use client';

import { STORYBOARD_NAME_LIMIT, type StoryboardDoc } from '@/lib/storyboard-doc';
import type { ReactNode } from 'react';
import type { SaveState } from './autosave';
import { SaveStatus } from './SaveStatus';
import { StudioStepper } from './StudioStepper';
import type { StudioStep } from './studio-steps';

export interface StudioHeadProps {
  doc: StoryboardDoc;
  /** The version Review shows; null: there is none. */
  shownVersionId: string | null;
  step: StudioStep;
  /** The variants, after the name. */
  editions: ReactNode;
  save: SaveState;
  onRetry: () => void;
  onRename: (name: string) => void;
  onClose: () => void;
  onStep: (step: StudioStep) => void;
}

const BACK = 'rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50';
const NAME = 'w-44 xl:max-w-72 xl:min-w-44 xl:w-auto xl:[field-sizing:content] rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-slate-900 hover:border-slate-400 focus:border-slate-400 focus:bg-white';

/** The first items of the top row: back to the list, the storyboard's name, its variants, the steps and the save state. */
export function StudioHead({ doc, shownVersionId, step, editions, save, onRetry, onRename, onClose, onStep }: StudioHeadProps) {
  return (
    <>
      <button type="button" className={BACK} aria-label="All storyboards" title="All storyboards" onClick={onClose}>
        <span aria-hidden>←</span>
      </button>
      <input aria-label="Storyboard name" title={doc.name} value={doc.name} maxLength={STORYBOARD_NAME_LIMIT} onChange={(event) => onRename(event.target.value)} className={NAME} />
      {editions}
      <StudioStepper step={step} doc={doc} shownVersionId={shownVersionId} onStep={onStep} />
      <SaveStatus save={save} onRetry={onRetry} />
    </>
  );
}
