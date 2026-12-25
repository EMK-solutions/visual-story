'use client';

import type { Ref } from 'react';
import type { AgentMode } from '@/lib/storyboard-doc';
import { CreateProgress } from './CreateProgress';
import { plural } from './scene-list';
import type { CreateRunState } from './use-create-run';

export type RunningState = Extract<CreateRunState, { kind: 'saving' | 'asking' }>;

export interface CreateRunningProps {
  state: RunningState;
  /** Gets the focus when the run starts. */
  titleRef: Ref<HTMLHeadingElement>;
}

const TITLES: Record<AgentMode, string> = {
  'key-frames': 'Creating the key frames',
  animated: 'Creating the animated draft',
  update: 'Updating from your notes',
};

/** 'Creating key frames for 2 scenes', 'Animating 2 scenes'; a run without a number of scenes by its kind. */
const titleOf = ({ mode, scenes }: RunningState): string =>
  scenes === undefined ? TITLES[mode] : `${mode === 'animated' ? 'Animating' : 'Creating key frames for'} ${plural(scenes, 'scene')}`;

/** A run under way, in the place of the create actions. */
export function CreateRunning({ state, titleRef }: CreateRunningProps) {
  return (
    <>
      <h2 ref={titleRef} tabIndex={-1} className="rounded text-base font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2">
        {titleOf(state)}
      </h2>
      <CreateProgress state={state} estimateSeconds={state.estimateSeconds ?? null} />
      <p className="text-sm text-slate-600">You can keep writing. This run uses the words as they were when it started.</p>
    </>
  );
}
