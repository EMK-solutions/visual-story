'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { formatWords } from '@/lib/layout-words';
import { DEFAULT_STORY_FORMAT } from '@/lib/story-format';
import type { StoryboardSettings } from '@/lib/storyboard-doc';
import { CreateProgress } from './CreateProgress';
import { CreateRunning } from './CreateRunning';
import { EstimateNote } from './EstimateNote';
import { OtherOptions } from './OtherOptions';
import type { OutlookLines } from './outlook-words';
import { RunOutlookLines } from './RunOutlookLines';
import { plural } from './scene-list';
import { lookNames } from './studio-steps';
import type { CreateRun } from './use-create-run';
import type { EstimatesState } from './use-estimates';
import type { ScenesEstimateState } from './use-scenes-estimate';

export interface CreatePanelProps {
  settings: StoryboardSettings;
  /** What the key frames are made from when the variant adapts another one; null: from the script alone. */
  adapts: string | null;
  /** The version shown is an animated draft: the action animates scenes, and key frames alone are the other option. */
  isDraft: boolean;
  /** *Apply new look*, under the names of the look. */
  newLook: ReactNode;
  /** A new look is being made: no run starts. */
  isApplyingLook: boolean;
  /** Without scenes nothing can be made. */
  hasScenes: boolean;
  /** How many scenes are ticked. */
  tickedCount: number;
  /** What stands under the button while nothing is ticked; null: nothing. */
  nothingTicked: string | null;
  outlook: OutlookLines;
  /** Of the ticked scenes. */
  estimate: ScenesEstimateState;
  /** Of the whole story, for the other option. */
  estimates: EstimatesState;
  run: CreateRun;
  onCreate: () => void;
}

/** Beside a page that scrolls the panel stays in sight, so the button is in reach; with the window's height it is as high as the scenes. */
const SIDE = 'min-[56.25rem]:sticky min-[56.25rem]:top-3 min-[56.25rem]:max-h-[calc(100dvh-4.5rem)] min-[56.25rem]:w-80 min-[56.25rem]:self-start min-[56.25rem]:overflow-y-auto review-wide:h-full review-wide:max-h-none';
const PANEL = `relative flex shrink-0 flex-col gap-3.5 rounded-lg border border-slate-300 bg-white px-5 py-[18px] outline-none focus-visible:ring-2 focus-visible:ring-slate-500 ${SIDE}`;
const MAIN = 'min-h-[46px] shrink-0 rounded-md border border-slate-900 bg-slate-900 px-3 text-[15px] font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50';

/** The pressed button goes away with the start of a run, and the run's title with its end: the focus goes on to the title, then to the result. Never to a button that costs money, and at the end never away from another place. */
function useRunFocus(isRunning: boolean) {
  const title = useRef<HTMLHeadingElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const wasRunning = useRef(isRunning);
  useEffect(() => {
    if (wasRunning.current === isRunning) return;
    wasRunning.current = isRunning;
    if (isRunning) title.current?.focus();
    // The title is gone by now, so its focus is on the body.
    else if (document.activeElement === document.body) result.current?.focus();
  }, [isRunning]);
  return { title, result };
}

type MainActionProps = Pick<CreatePanelProps, 'isDraft' | 'isApplyingLook' | 'tickedCount' | 'nothingTicked' | 'outlook' | 'estimate' | 'onCreate'>;

/** 'Create key frames for 2 scenes'; on an animated draft 'Animate 2 scenes'. */
function actionWords(isDraft: boolean, count: number): string {
  if (isDraft) return count === 0 ? 'Animate scenes' : `Animate ${plural(count, 'scene')}`;
  return count === 0 ? 'Create key frames' : `Create key frames for ${plural(count, 'scene')}`;
}

/** *Create key frames for 2 scenes*: why it cannot run, its time and cost, and what it does to the storyboard. */
function MainAction({ isDraft, isApplyingLook, tickedCount, nothingTicked, outlook, estimate, onCreate }: MainActionProps) {
  const problem = estimate.status === 'ready' ? estimate.answer.problem : null;
  const isDisabled = isApplyingLook || tickedCount === 0 || estimate.status === 'loading' || problem !== null;
  return (
    <>
      {problem === null ? null : (
        <p role="note" className="text-sm text-amber-800">
          {problem}
        </p>
      )}
      <button type="button" disabled={isDisabled} onClick={onCreate} className={MAIN}>
        {actionWords(isDraft, tickedCount)}
      </button>
      {tickedCount > 0 || nothingTicked === null ? null : <p className="text-sm text-slate-600">{nothingTicked}</p>}
      {estimate.status === 'none' ? null : <EstimateNote estimate={estimate.status === 'ready' ? { status: 'ready', estimate: estimate.answer.estimate } : estimate} />}
      <RunOutlookLines {...outlook} />
    </>
  );
}

const PLAIN_FORMAT = formatWords(DEFAULT_STORY_FORMAT);

/** The shape and the usual layout; nothing for a plain story. */
function FormatNames({ format }: Pick<StoryboardSettings, 'format'>) {
  const words = formatWords(format);
  if (words === PLAIN_FORMAT) return null;
  return (
    <div>
      <p className="text-[13px] text-slate-600">Format</p>
      <p>{words}</p>
    </div>
  );
}

/** The right side of *Create*: one action with its time and cost, the look, and the other kind of version for the whole story under *Other options*; during a run its steps. */
export function CreatePanel({ settings, adapts, newLook, hasScenes, estimates, run, ...main }: CreatePanelProps) {
  const { state } = run;
  const running = state.kind === 'saving' || state.kind === 'asking' ? state : null;
  const panel = useRef<HTMLElement>(null);
  const { title, result } = useRunFocus(running !== null);
  const other = main.isDraft ? 'key-frames' : 'animated';
  const startOther = () => void run.start(other, estimates.status === 'ready' ? estimates.answer.estimates?.[other].seconds?.one : undefined);
  const hide = () => {
    panel.current?.focus();
    run.clear();
  };

  return (
    <section ref={panel} tabIndex={-1} aria-label="Key frames" className={PANEL}>
      {running !== null ? (
        <CreateRunning state={running} titleRef={title} />
      ) : (
        <>
          <MainAction {...main} />
          <CreateProgress state={state} estimateSeconds={null} onHide={hide} boxRef={result} />
        </>
      )}
      <div className="space-y-2 border-t border-slate-200 pt-3 text-sm text-slate-900">
        <div>
          <p className="text-[13px] text-slate-600">Look</p>
          <p>{lookNames(settings).join(', ')}</p>
        </div>
        {newLook}
        <FormatNames format={settings.format} />
        {adapts === null ? null : (
          <div>
            <p className="text-[13px] text-slate-600">Content</p>
            <p className="wrap-anywhere">{adapts}</p>
          </div>
        )}
      </div>
      {running === null ? <OtherOptions mode={other} startsOpen={state.kind === 'failed' && state.mode === other} estimates={estimates} isDisabled={!hasScenes || main.isApplyingLook} onStart={startOther} /> : null}
    </section>
  );
}
