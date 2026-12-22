'use client';

import { useEffect, useRef } from 'react';
import type { StoryboardSettings } from '@/lib/storyboard-doc';
import { CreateProgress } from './CreateProgress';
import { CreateRunning } from './CreateRunning';
import { EstimateNote } from './EstimateNote';
import { OtherOptions } from './OtherOptions';
import { plural } from './scene-list';
import { lookNames } from './studio-steps';
import type { CreateRun } from './use-create-run';
import type { EstimatesState } from './use-estimates';

export interface CreatePanelProps {
  settings: StoryboardSettings;
  sceneCount: number;
  /** A storyboard exists: a run makes a new version beside it. */
  hasStoryboard: boolean;
  estimates: EstimatesState;
  run: CreateRun;
}

const PANEL = 'relative flex shrink-0 flex-col gap-3.5 rounded-lg border border-slate-300 bg-white px-5 py-[18px] min-[56.25rem]:w-80 review-wide:min-h-0 review-wide:overflow-y-auto';
const MAIN = 'min-h-[46px] shrink-0 rounded-md border border-slate-900 bg-slate-900 px-3 text-[15px] font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50';

/** The pressed button goes away with the start of a run, and the run's title with its end: the focus goes on to what stands there now. At the end it is never taken from another place. */
function useRunFocus(isRunning: boolean) {
  const title = useRef<HTMLHeadingElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const wasRunning = useRef(isRunning);
  useEffect(() => {
    if (wasRunning.current === isRunning) return;
    wasRunning.current = isRunning;
    if (isRunning) title.current?.focus();
    // The title is gone by now, so its focus is on the body.
    else if (document.activeElement === document.body) main.current?.focus();
  }, [isRunning]);
  return { title, main };
}

/** The right side of *Create*: one action with its time and cost, the look, and the animated draft under *Other options*; during a run its steps. */
export function CreatePanel({ settings, sceneCount, hasStoryboard, estimates, run }: CreatePanelProps) {
  const { state } = run;
  const running = state.kind === 'saving' || state.kind === 'asking' ? state : null;
  const { title, main } = useRunFocus(running !== null);
  const answer = estimates.status === 'ready' ? estimates.answer : null;
  const problem = answer?.problem ?? null;
  const isDisabled = estimates.status === 'loading' || problem !== null;
  // An update has no estimate yet.
  const seconds = running === null || running.mode === 'update' ? null : (answer?.estimates?.[running.mode].seconds?.one ?? null);

  return (
    <section aria-label="Key frames" className={PANEL}>
      {running !== null ? (
        <CreateRunning state={running} estimateSeconds={seconds} titleRef={title} />
      ) : (
        <>
          {problem === null ? null : (
            <p role="note" className="text-sm text-amber-800">
              {problem}
            </p>
          )}
          <button ref={main} type="button" disabled={isDisabled} onClick={() => void run.start('key-frames')} className={MAIN}>
            {`Create key frames for ${plural(sceneCount, 'scene')}`}
          </button>
          <EstimateNote estimates={estimates} mode="key-frames" />
          {hasStoryboard ? <p className="text-sm text-slate-700">This makes a new version of the whole story. The version you have stays.</p> : null}
          <CreateProgress state={state} estimateSeconds={null} onHide={run.clear} />
        </>
      )}
      <div className="border-t border-slate-200 pt-3 text-sm text-slate-900">
        <p className="text-[13px] text-slate-600">Look</p>
        <p>{lookNames(settings).join(', ')}</p>
      </div>
      {running === null ? <OtherOptions estimates={estimates} isDisabled={isDisabled} onAnimated={() => void run.start('animated')} /> : null}
    </section>
  );
}
