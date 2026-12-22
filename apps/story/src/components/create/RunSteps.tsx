'use client';

import type { ReactNode } from 'react';
import { formatElapsed } from './create-outcome';
import type { RunView } from './run-view';

export interface RunStepsProps {
  view: RunView;
  /** Stands between the finished steps and the total. */
  children?: ReactNode;
}

/** The columns of a step: mark, words, time. */
export const STEP_ROW = 'grid grid-cols-[0.75rem_1fr_2.5rem] items-center gap-x-2';

/** The finished steps of a run and its total; only `children` before the first one is finished. */
export function RunSteps({ view, children }: RunStepsProps) {
  const hasFinished = view.finished.length > 0;
  return (
    <>
      {hasFinished && (
        <ul aria-label="Finished steps" className="space-y-0.5">
          {view.finished.map((step, index) => (
            <li key={index} className={STEP_ROW}>
              <span aria-hidden>✓</span>
              <span>{step.words}</span>
              <span className="tabular-nums">{formatElapsed(step.seconds)}</span>
            </li>
          ))}
        </ul>
      )}
      {children}
      {hasFinished && (
        <p className={`${STEP_ROW} text-slate-600`}>
          <span className="col-span-2">Total</span>
          <span className="tabular-nums">{formatElapsed(view.total)}</span>
        </p>
      )}
    </>
  );
}
