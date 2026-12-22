'use client';

import type { StoryboardMode, StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { estimateLines } from '@/lib/storyboard-estimate';
import { CreateAction } from './CreateAction';
import { CreateProgress } from './CreateProgress';
import { CreateScenes } from './CreateScenes';
import { STEP_SCROLL } from './studio-steps';
import type { CreateRun } from './use-create-run';
import type { EstimatesState } from './use-estimates';

export interface CreateStepProps {
  storyboardId: string;
  scenes: StoryboardScene[];
  /** The storyboard whose pictures are shown (`keptStoryboard`). */
  version: StoryboardVersion | null;
  onScript: () => void;
  estimates: EstimatesState;
  run: CreateRun;
}

function linesOf(estimates: EstimatesState, mode: StoryboardMode): string[] {
  if (estimates.status === 'loading') return ['Estimating…'];
  if (estimates.status === 'failed') return [estimates.message];
  return estimates.answer.estimates === null ? [] : estimateLines(estimates.answer.estimates[mode]);
}

const PANEL = 'relative flex shrink-0 flex-col gap-3.5 rounded-lg border border-slate-300 bg-white px-5 py-4 min-[56.25rem]:w-80 review-wide:min-h-0 review-wide:overflow-y-auto';

/** Step 3: the scenes with what there is of each, and beside them the create actions and the run as it goes. */
export function CreateStep({ storyboardId, scenes, version, onScript, estimates, run }: CreateStepProps) {
  const { state } = run;
  const problem = estimates.status === 'ready' ? estimates.answer.problem : null;
  const isBusy = state.kind === 'saving' || state.kind === 'asking';
  const isDisabled = estimates.status === 'loading' || isBusy || problem !== null;
  const mode = state.kind === 'idle' ? 'key-frames' : state.mode;
  // An update has no estimate yet.
  const seconds = estimates.status === 'ready' && mode !== 'update' ? (estimates.answer.estimates?.[mode].seconds?.one ?? null) : null;

  return (
    <div className="relative flex flex-col gap-3.5 pb-1 min-[56.25rem]:flex-row review-wide:h-full review-wide:min-h-0">
      <div className={`${STEP_SCROLL} min-w-0 min-[56.25rem]:flex-1`}>
        <div className="mx-auto w-full max-w-[56rem] pt-2">
          <CreateScenes storyboardId={storyboardId} scenes={scenes} version={version} onScript={onScript} />
        </div>
      </div>
      <div className={PANEL}>
        {problem !== null && (
          <p role="note" className="text-sm text-amber-800">
            {problem}
          </p>
        )}
        <CreateAction
          title="Create storyboard"
          hint="Key frames, key visuals and a hint into each frame."
          lines={linesOf(estimates, 'key-frames')}
          isPrimary
          isDisabled={isDisabled}
          onCreate={() => void run.start('key-frames')}
        />
        <CreateAction
          title="Create animated draft"
          hint="Every picture and every move, in one go. Opens in the player."
          lines={linesOf(estimates, 'animated')}
          isDisabled={isDisabled}
          onCreate={() => void run.start('animated')}
        />
        <CreateProgress state={state} estimateSeconds={seconds} onHide={run.clear} />
      </div>
    </div>
  );
}
