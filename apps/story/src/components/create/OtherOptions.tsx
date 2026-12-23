'use client';

import { useState } from 'react';
import { EstimateNote } from './EstimateNote';
import { TEXT_BUTTON } from './option-card';
import { PAGE_BUTTON } from './page-field';
import type { EstimatesState } from './use-estimates';

export interface OtherOptionsProps {
  /** Open from the start: after an animated draft that failed. */
  startsOpen: boolean;
  /** Of the whole story. */
  estimates: EstimatesState;
  isDisabled: boolean;
  onAnimated: () => void;
}

/** *Other options*: the animated draft of the whole story with its own estimate, since it costs more, and why it cannot run. */
export function OtherOptions({ startsOpen, estimates, isDisabled, onAnimated }: OtherOptionsProps) {
  const [isOpen, setOpen] = useState(startsOpen);
  const problem = estimates.status === 'ready' ? estimates.answer.problem : null;
  return (
    <div className="flex flex-col items-start gap-1.5">
      <button type="button" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)} className={TEXT_BUTTON}>
        Other options
      </button>
      {isOpen ? (
        <>
          <button type="button" disabled={isDisabled || estimates.status === 'loading' || problem !== null} onClick={onAnimated} className={`${PAGE_BUTTON} disabled:cursor-not-allowed`}>
            Create animated draft
          </button>
          {problem === null ? null : (
            <p role="note" className="text-sm text-amber-800">
              {problem}
            </p>
          )}
          <p className="text-[13px] text-slate-600">Every picture and every move of the whole story in one go.</p>
          <EstimateNote estimate={estimates.status === 'ready' ? { status: 'ready', estimate: estimates.answer.estimates?.animated ?? null } : estimates} />
        </>
      ) : null}
    </div>
  );
}
