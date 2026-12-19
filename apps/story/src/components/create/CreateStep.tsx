'use client';

import type { StoryboardDoc, StoryboardMode } from '@/lib/storyboard-doc';
import { estimateLines } from '@/lib/storyboard-estimate';
import { CreateAction } from './CreateAction';
import { CreateProgress } from './CreateProgress';
import type { CreateRun } from './use-create-run';
import type { EstimatesState } from './use-estimates';

export interface CreateStepProps {
  doc: StoryboardDoc;
  estimates: EstimatesState;
  run: CreateRun;
}

function linesOf(estimates: EstimatesState, mode: StoryboardMode): string[] {
  if (estimates.status === 'loading') return ['Estimating…'];
  if (estimates.status === 'failed') return [estimates.message];
  return estimates.answer.estimates === null ? [] : estimateLines(estimates.answer.estimates[mode]);
}

const sceneLabel = (title: string, index: number): string => `Scene ${index + 1} · ${title.trim() === '' ? `Scene ${index + 1}` : title}`;

/** Step 3: the two create actions with what each will cost and take, and the run as it goes. */
export function CreateStep({ doc, estimates, run }: CreateStepProps) {
  const { state } = run;
  const problem = estimates.status === 'ready' ? estimates.answer.problem : null;
  const isBusy = state.kind === 'saving' || state.kind === 'asking';
  const isDisabled = estimates.status === 'loading' || isBusy || problem !== null;
  const mode = state.kind === 'idle' ? 'key-frames' : state.mode;
  const seconds = estimates.status === 'ready' ? (estimates.answer.estimates?.[mode].seconds?.one ?? null) : null;

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-slate-900">Create</h2>
      {problem !== null && (
        <p role="note" className="text-sm text-amber-800">
          {problem}
        </p>
      )}
      <div className="flex gap-4">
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
      </div>
      <CreateProgress state={state} sceneTitles={doc.scenes.map((scene, index) => sceneLabel(scene.title, index))} estimateSeconds={seconds} onHide={run.clear} />
    </div>
  );
}
