import type { StoryboardScene } from '@/lib/storyboard-doc';
import { ScenePage } from './ScenePage';
import { canAddScene, updateScene, type ScenesUpdate } from './scene-list';
import type { SceneActions } from './use-scene-actions';

export interface OpenSceneProps {
  scene: StoryboardScene;
  position: number;
  scenes: StoryboardScene[];
  update: ScenesUpdate;
  actions: SceneActions;
}

/** The page of the open scene, with its changes and actions put on the list of scenes. */
export function OpenScene({ scene, position, scenes, update, actions }: OpenSceneProps) {
  return (
    <ScenePage
      scene={scene}
      position={position}
      count={scenes.length}
      canAdd={canAddScene(scenes)}
      onChange={(patch) => update((current) => updateScene(current, scene.id, patch))}
      onMove={(delta) => actions.move(position, delta)}
      onDuplicate={() => actions.duplicate(position)}
      onDelete={() => actions.remove(position)}
    />
  );
}
