'use client';

import type { StoryboardDoc, StoryboardScene, StoryboardSettings, StoryboardVersion } from '@/lib/storyboard-doc';
import { CreatePanel } from './CreatePanel';
import { CreateScenes } from './CreateScenes';
import { STEP_SCROLL } from './studio-steps';
import type { CreateRun } from './use-create-run';
import type { EstimatesState } from './use-estimates';

export interface CreateStepProps extends Pick<StoryboardDoc, 'notes' | 'approvals'> {
  storyboardId: string;
  settings: StoryboardSettings;
  scenes: StoryboardScene[];
  /** The storyboard whose pictures are shown (`keptStoryboard`). */
  version: StoryboardVersion | null;
  onScript: () => void;
  estimates: EstimatesState;
  run: CreateRun;
}

/** Step 3: the scenes with what there is of each, and beside them the create action and the run as it goes. */
export function CreateStep({ storyboardId, settings, scenes, notes, approvals, version, onScript, estimates, run }: CreateStepProps) {
  return (
    <div className="relative flex flex-col gap-3.5 pb-1 min-[56.25rem]:flex-row review-wide:h-full review-wide:min-h-0">
      <div className={`${STEP_SCROLL} min-w-0 min-[56.25rem]:flex-1`}>
        <div className="mx-auto w-full max-w-[56rem] pt-2">
          <CreateScenes storyboardId={storyboardId} scenes={scenes} notes={notes} approvals={approvals} version={version} onScript={onScript} />
        </div>
      </div>
      <CreatePanel settings={settings} sceneCount={scenes.length} hasStoryboard={version !== null} estimates={estimates} run={run} />
    </div>
  );
}
