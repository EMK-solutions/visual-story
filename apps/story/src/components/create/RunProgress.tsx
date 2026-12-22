'use client';

import { CreateProgress } from './CreateProgress';
import type { CreateOutcome } from './create-outcome';
import type { ReviewActions } from './review-actions';

export interface RunProgressProps {
  /** What the last create run did (without `actions`; with them, the run's own state is shown). */
  outcome: CreateOutcome | null;
  onHideOutcome: () => void;
  actions?: ReviewActions;
}

/**
 * What a run brought: a failure, the faults left in a kept version, a finished create run; a low box that scrolls inside.
 * Nothing while a run is under way (the top bar shows it), nor after a kept update without faults.
 */
export function RunProgress({ outcome, onHideOutcome, actions }: RunProgressProps) {
  const state = actions ? actions.run.state : outcome && { kind: 'done' as const, mode: outcome.mode, outcome };
  if (state === null || (state.kind !== 'done' && state.kind !== 'failed')) return null;
  if (state.kind === 'done' && state.mode === 'update' && state.outcome.faultsLeft.count === 0) return null;
  return (
    <div className="max-h-24 shrink-0 overflow-y-auto">
      <CreateProgress state={state} sceneTitles={[]} estimateSeconds={null} onHide={actions ? actions.run.clear : onHideOutcome} notes={actions?.notes} />
    </div>
  );
}
