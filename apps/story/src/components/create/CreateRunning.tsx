'use client';

import type { Ref } from 'react';
import type { AgentMode } from '@/lib/storyboard-doc';
import { CreateProgress } from './CreateProgress';
import type { CreateRunState } from './use-create-run';

export type RunningState = Extract<CreateRunState, { kind: 'saving' | 'asking' }>;

export interface CreateRunningProps {
  state: RunningState;
  /** About how long one answer takes, when known. */
  estimateSeconds: number | null;
  /** Gets the focus when the run starts. */
  titleRef: Ref<HTMLHeadingElement>;
}

const TITLES: Record<AgentMode, string> = {
  'key-frames': 'Creating the key frames',
  animated: 'Creating the animated draft',
  update: 'Updating the storyboard',
};

/** A run under way, in the place of the create actions. */
export function CreateRunning({ state, estimateSeconds, titleRef }: CreateRunningProps) {
  return (
    <>
      <h2 ref={titleRef} tabIndex={-1} className="rounded text-base font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2">
        {TITLES[state.mode]}
      </h2>
      <CreateProgress state={state} estimateSeconds={estimateSeconds} />
      <p className="text-sm text-slate-600">You can go on with the script. This run uses the words as they were when it started.</p>
    </>
  );
}
