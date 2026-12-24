'use client';

import type { ReactNode } from 'react';
import { SCENE_LIMITS, type StoryboardScene } from '@/lib/storyboard-doc';
import { PAGE_BUTTON } from './page-field';
import { canAddScene } from './scene-list';
import { SceneTotals } from './SceneTotals';

export interface SceneListEndProps {
  scenes: StoryboardScene[];
  /** The sum of the times shown; left out: as long as the words take. */
  seconds?: number;
  onAdd: () => void;
  /** Between *Add scene* and the totals. */
  children?: ReactNode;
}

/** Below the scenes: *Add scene*, the links of the step and the length of the story. */
export function SceneListEnd({ scenes, seconds, onAdd, children }: SceneListEndProps) {
  const canAdd = canAddScene(scenes);
  return (
    <div className="flex shrink-0 flex-col gap-2 px-1 pb-1">
      <button type="button" disabled={!canAdd} onClick={onAdd} className={PAGE_BUTTON}>
        Add scene
      </button>
      {canAdd ? null : <p className="text-xs text-slate-600">{`A storyboard holds at most ${SCENE_LIMITS.scenes} scenes.`}</p>}
      {children}
      <SceneTotals scenes={scenes} seconds={seconds} />
    </div>
  );
}
