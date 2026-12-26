import type { ReactNode } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { StoryFormat } from '@/lib/story-format';
import { ScenePage } from './ScenePage';
import { canAddScene, updateScene, type ScenesUpdate } from './scene-list';
import type { SceneActions } from './use-scene-actions';

export interface OpenSceneProps {
  scene: StoryboardScene;
  position: number;
  scenes: StoryboardScene[];
  format: StoryFormat;
  update: ScenesUpdate;
  actions: SceneActions;
  /** How long its voice is, when that says its words. */
  voiceSeconds?: number;
  voiceBar?: ReactNode;
}

/** The page of the open scene, with its changes and actions put on the list of scenes. */
export function OpenScene({ scene, position, scenes, format, update, actions, voiceSeconds, voiceBar }: OpenSceneProps) {
  return (
    <ScenePage
      scene={scene}
      position={position}
      count={scenes.length}
      format={format}
      canAdd={canAddScene(scenes)}
      voiceSeconds={voiceSeconds}
      voiceBar={voiceBar}
      onChange={(patch) => update((current) => updateScene(current, scene.id, patch))}
      onMove={(delta) => actions.move(position, delta)}
      onDuplicate={() => actions.duplicate(position)}
      onDelete={() => actions.remove(position)}
    />
  );
}
