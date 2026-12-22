'use client';

import { useState } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { CopyScript } from './CopyScript';
import { ExamplePicker } from './ExamplePicker';
import { ScenePage } from './ScenePage';
import { SceneList } from './SceneList';
import { ScriptImport } from './ScriptImport';
import { canAddScene, openIndex, updateScene, type ScenesUpdate } from './scene-list';
import { useSceneActions } from './use-scene-actions';
import type { ScriptPlace } from './use-script-place';

export interface ScenesStepProps {
  scenes: StoryboardScene[];
  update: ScenesUpdate;
  /** The storyboard's name and a rename, for *Start from an example*. */
  name: string;
  rename: (name: string) => void;
  place: ScriptPlace;
}

/** Step 2: the scenes in a list, one of them open beside it. */
export function ScenesStep({ scenes, update, name, rename, place }: ScenesStepProps) {
  const actions = useSceneActions(scenes, update, place);
  const [notices, setNotices] = useState<string[]>([]);
  const index = openIndex(scenes, place.sceneId);
  const scene = scenes[index];
  const onNotices = (next: string[]) => {
    setNotices(next);
    actions.openFirst();
  };

  return (
    <div ref={actions.root} className="relative flex flex-col gap-3.5 pb-1 min-[56.25rem]:flex-row review-wide:h-full review-wide:min-h-0">
      <SceneList scenes={scenes} current={index} isOpen={place.isListOpen} onOpen={place.setListOpen} onSelect={place.select} onMove={actions.move} onAdd={actions.add}>
        <ScriptImport scenes={scenes} update={update} onNotices={onNotices} />
        <CopyScript scenes={scenes} />
        <ExamplePicker scenes={scenes} update={update} name={name} rename={rename} onNotices={onNotices} />
        {notices.length > 0 ? (
          <ul className="list-disc pl-5 text-xs text-slate-600">
            {notices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
        ) : null}
      </SceneList>
      <div className="relative min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-7 pt-4 pb-7 review-wide:min-h-0 review-wide:overflow-y-auto">
        <div className="mx-auto max-w-[70rem] review-wide:h-full">
          {scene === undefined ? (
            <p className="text-sm text-slate-600">No scenes yet. Add one, paste a script or start from an example.</p>
          ) : (
            <ScenePage
              key={scene.id}
              scene={scene}
              position={index}
              count={scenes.length}
              canAdd={canAddScene(scenes)}
              onChange={(patch) => update((current) => updateScene(current, scene.id, patch))}
              onMove={(delta) => actions.move(index, delta)}
              onDuplicate={() => actions.duplicate(index)}
              onDelete={() => actions.remove(index)}
            />
          )}
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {actions.announcement}
      </p>
    </div>
  );
}
