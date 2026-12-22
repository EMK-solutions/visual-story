'use client';

import { useRef, useState } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { ImportNotices } from './ImportNotices';
import { TEXT_BUTTON } from './option-card';
import { SceneList } from './SceneList';
import { ScenePage } from './ScenePage';
import { ScriptTools } from './ScriptTools';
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

const PANEL = 'relative min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-7 pt-4 pb-7 review-wide:min-h-0 review-wide:overflow-y-auto';

/** Step 2: the scenes in a list, one of them open beside it; in its place the page to import or copy the script. */
export function ScenesStep({ scenes, update, name, rename, place }: ScenesStepProps) {
  const actions = useSceneActions(scenes, update, place);
  const [isImporting, setImporting] = useState(false);
  const [notices, setNotices] = useState<string[]>([]);
  const link = useRef<HTMLButtonElement>(null);
  const index = openIndex(scenes, place.sceneId);
  const scene = scenes[index];

  const toScene = (act: () => void) => {
    setImporting(false);
    act();
  };
  const onImported = (next: string[]) => {
    setNotices(next);
    toScene(actions.openFirst);
  };
  const onClose = () => {
    setImporting(false);
    // A collapsed list has no link.
    if (link.current) link.current.focus();
    else actions.focusTitle();
  };
  const hideNotices = () => {
    setNotices([]);
    actions.focusTitle();
  };

  return (
    <div ref={actions.root} className="relative flex flex-col gap-3.5 pb-1 min-[56.25rem]:flex-row review-wide:h-full review-wide:min-h-0">
      {scene === undefined ? null : (
        <SceneList
          scenes={scenes}
          current={isImporting ? -1 : index}
          isOpen={place.isListOpen}
          onOpen={place.setListOpen}
          onSelect={(id) => toScene(() => place.select(id))}
          onMove={actions.move}
          onAdd={() => toScene(actions.add)}
        >
          <button ref={link} type="button" aria-expanded={isImporting} onClick={() => setImporting(!isImporting)} className={`${TEXT_BUTTON} text-left`}>
            Import or copy the script
          </button>
        </SceneList>
      )}
      <div className={PANEL}>
        <div className="mx-auto flex max-w-[70rem] flex-col review-wide:h-full">
          {scene === undefined || isImporting ? (
            <ScriptTools scenes={scenes} update={update} name={name} rename={rename} onImported={onImported} onFirstScene={actions.add} onClose={onClose} />
          ) : (
            <>
              <ImportNotices notices={notices} onHide={hideNotices} />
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
            </>
          )}
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {actions.announcement}
      </p>
    </div>
  );
}
