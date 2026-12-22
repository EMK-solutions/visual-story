'use client';

import { CreateProgress } from './CreateProgress';
import { sceneLabel, type CreateOutcome } from './create-outcome';
import type { ReviewActions } from './review-actions';

export interface RunProgressProps {
  /** What the last create run did (without `actions`; with them, the run's own state is shown). */
  outcome: CreateOutcome | null;
  onHideOutcome: () => void;
  actions?: ReviewActions;
}

/** The run as it goes (create or update) with `actions`, else the last outcome; a low box that scrolls inside. Nothing when there is nothing to show. */
export function RunProgress({ outcome, onHideOutcome, actions }: RunProgressProps) {
  const state = actions ? actions.run.state : outcome && { kind: 'done' as const, mode: outcome.mode, outcome };
  if (state === null || state.kind === 'idle') return null;
  const sceneTitles = actions?.scenes.map((scene, index) => sceneLabel(index + 1, scene.title)) ?? [];
  return (
    <div className="max-h-24 shrink-0 overflow-y-auto">
      <CreateProgress state={state} sceneTitles={sceneTitles} estimateSeconds={null} onHide={actions ? actions.run.clear : onHideOutcome} notes={actions?.notes} />
    </div>
  );
}
