import type { StoryboardScene } from '@/lib/storyboard-doc';
import { sceneLabel } from './scene-list';
import type { ProposalState } from './use-proposal';

export interface WholeRecordingProps {
  scenes: readonly StoryboardScene[];
  state: Pick<ProposalState, 'wholeSceneId' | 'chooseWhole'>;
}

/** Nothing fits: one recording can still be given to a scene as a whole. */
export function WholeRecording({ scenes, state }: WholeRecordingProps) {
  return (
    <label className="flex w-fit max-w-full flex-wrap items-center gap-2 text-sm text-slate-700">
      Use the whole recording for
      <select
        value={state.wholeSceneId ?? ''}
        onChange={(event) => state.chooseWhole(event.target.value)}
        className="min-h-[34px] max-w-full rounded-md border border-slate-400 bg-white px-2 text-sm text-slate-900"
      >
        <option value="" disabled>
          Choose a scene
        </option>
        {scenes.map((scene, index) => (
          <option key={scene.id} value={scene.id}>
            {scene.title.trim() === '' ? sceneLabel(scene, index) : `${index + 1} ${scene.title}`}
          </option>
        ))}
      </select>
    </label>
  );
}
