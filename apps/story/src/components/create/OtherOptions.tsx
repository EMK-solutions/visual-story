'use client';

import { useState } from 'react';
import type { StoryboardMode } from '@/lib/storyboard-doc';
import { EstimateNote } from './EstimateNote';
import { TEXT_BUTTON } from './option-card';
import { PAGE_BUTTON } from './page-field';
import type { EstimatesState } from './use-estimates';

export interface OtherOptionsProps {
  /** What the main action of the page does not make. */
  mode: StoryboardMode;
  /** Open from the start: after such a run that failed. */
  startsOpen: boolean;
  /** Of the whole story. */
  estimates: EstimatesState;
  isDisabled: boolean;
  onStart: () => void;
}

const WORDS: Record<StoryboardMode, { action: string; line: string }> = {
  animated: { action: 'Create animated draft', line: 'Every picture and every move of the whole story in one go.' },
  'key-frames': { action: 'Create key frames only', line: 'A new storyboard of the whole story, with key frames and without moves.' },
};

/** *Other options*: the other kind of version for the whole story with its own estimate, and why it cannot run. */
export function OtherOptions({ mode, startsOpen, estimates, isDisabled, onStart }: OtherOptionsProps) {
  const [isOpen, setOpen] = useState(startsOpen);
  const problem = estimates.status === 'ready' ? estimates.answer.problem : null;
  return (
    <div className="flex flex-col items-start gap-1.5">
      <button type="button" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)} className={TEXT_BUTTON}>
        Other options
      </button>
      {isOpen ? (
        <>
          <button type="button" disabled={isDisabled || estimates.status === 'loading' || problem !== null} onClick={onStart} className={`${PAGE_BUTTON} disabled:cursor-not-allowed`}>
            {WORDS[mode].action}
          </button>
          {problem === null ? null : (
            <p role="note" className="text-sm text-amber-800">
              {problem}
            </p>
          )}
          <p className="text-[13px] text-slate-600">{WORDS[mode].line}</p>
          <EstimateNote estimate={estimates.status === 'ready' ? { status: 'ready', estimate: estimates.answer.estimates?.[mode] ?? null } : estimates} />
        </>
      ) : null}
    </div>
  );
}
