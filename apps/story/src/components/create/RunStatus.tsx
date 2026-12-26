'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { RunNow } from './RunNow';
import { RunSteps } from './RunSteps';
import { SAVING_VIEW, runView } from './run-view';
import type { CreateRunState } from './use-create-run';
import { useElapsed } from './use-elapsed';

export interface RunStatusProps {
  state: Extract<CreateRunState, { kind: 'saving' | 'asking' }>;
}

/** The run under way, in the place of the update menu: the current step in the bar, the finished ones in a box below that folds. */
export function RunStatus({ state }: RunStatusProps) {
  const chip = useRef<HTMLDivElement>(null);
  const boxId = useId();
  const [isOpen, setOpen] = useState(true);
  const isAsking = state.kind === 'asking';
  const elapsed = useElapsed(isAsking ? state.startedAt : null);
  const view = isAsking ? runView(state, elapsed) : SAVING_VIEW;
  const hasSteps = view.finished.length > 0;
  // The menu button that the chip replaces had the focus.
  useEffect(() => {
    if (document.activeElement === document.body) chip.current?.focus();
  }, []);
  return (
    <div className="relative">
      <div ref={chip} tabIndex={-1} className="flex items-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-3 py-1 text-sm text-slate-800">
        <RunNow words={view.now.words} seconds={isAsking ? view.now.seconds : null} />
        {hasSteps && (
          <button
            type="button"
            aria-label="Steps of the run"
            aria-expanded={isOpen}
            aria-controls={isOpen ? boxId : undefined}
            onClick={() => setOpen(!isOpen)}
            className="-mr-1 rounded px-1 text-slate-600 hover:bg-slate-200"
          >
            <span aria-hidden>{isOpen ? '▴' : '▾'}</span>
          </button>
        )}
      </div>
      {hasSteps && isOpen && (
        <div id={boxId} className="absolute top-full right-0 z-20 mt-1 w-max max-w-[calc(100vw-2rem)] space-y-0.5 rounded-md border border-slate-300 bg-white p-3 text-sm text-slate-800 shadow-lg">
          <RunSteps view={view} />
        </div>
      )}
    </div>
  );
}
