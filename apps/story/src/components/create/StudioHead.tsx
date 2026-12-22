'use client';

import { STORYBOARD_NAME_LIMIT, type StoryboardDoc } from '@/lib/storyboard-doc';
import type { SaveState } from './autosave';
import { SaveStatus } from './SaveStatus';
import { StudioStepper } from './StudioStepper';
import type { StudioStep } from './studio-steps';

export interface StudioHeadProps {
  doc: StoryboardDoc;
  step: StudioStep;
  save: SaveState;
  onRetry: () => void;
  onRename: (name: string) => void;
  onClose: () => void;
  onStep: (step: StudioStep) => void;
  /** Step 4: the same parts as items of one row. */
  isCompact?: boolean;
}

const BUTTON = 'rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50';
const NAME = 'rounded-md border border-slate-300 px-2 text-slate-900 font-semibold';

/** Back to the list, the storyboard's name, its save state and the steps. */
export function StudioHead({ doc, step, save, onRetry, onRename, onClose, onStep, isCompact = false }: StudioHeadProps) {
  const back = (
    <button type="button" className={BUTTON} aria-label={isCompact ? 'All storyboards' : undefined} title={isCompact ? 'All storyboards' : undefined} onClick={onClose}>
      {isCompact ? <span aria-hidden>←</span> : 'All storyboards'}
    </button>
  );
  const name = (
    <input
      aria-label="Storyboard name"
      value={doc.name}
      maxLength={STORYBOARD_NAME_LIMIT}
      onChange={(event) => onRename(event.target.value)}
      className={`${NAME} ${isCompact ? 'w-44 py-1 text-sm' : 'min-w-64 flex-1 py-1.5 text-base'}`}
    />
  );
  const stepper = <StudioStepper step={step} doc={doc} onStep={onStep} isCompact={isCompact} />;
  const status = <SaveStatus save={save} onRetry={onRetry} />;
  if (isCompact) {
    return (
      <>
        {back}
        {name}
        {stepper}
        {status}
      </>
    );
  }
  return (
    <>
      <header className="flex flex-wrap items-center gap-3">
        {back}
        {name}
        {status}
      </header>
      {stepper}
    </>
  );
}
