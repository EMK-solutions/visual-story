'use client';

import { useMemo } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { StoryFormat } from '@/lib/story-format';
import { sceneVoiceRows } from '@/lib/voice-needs';
import { ImportNotices } from './ImportNotices';
import { OpenScene } from './OpenScene';
import { TEXT_BUTTON } from './option-card';
import { SceneList } from './SceneList';
import { ScriptTools } from './ScriptTools';
import { openIndex, type ScenesUpdate } from './scene-list';
import { useSceneActions } from './use-scene-actions';
import type { ScriptPlace } from './use-script-place';
import { useScriptTools } from './use-script-tools';
import type { StoryVoiceState } from './use-story-voice';
import { VoicePanel } from './VoicePanel';
import { fittingSeconds, voiceLinkWords } from './voice-words';

export interface ScenesStepProps {
  scenes: StoryboardScene[];
  update: ScenesUpdate;
  /** The shape and the usual layout, from Brief. */
  format: StoryFormat;
  /** The storyboard's name and a rename, for *Start from an example*. */
  name: string;
  rename: (name: string) => void;
  place: ScriptPlace;
  /** Given together with `voice`. */
  storyboardId?: string;
  /** Without it neither the link *Voice* nor its panel. */
  voice?: StoryVoiceState;
}

const PANEL = 'relative min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-7 pt-4 pb-7 review-wide:min-h-0 review-wide:overflow-y-auto';

/** Step 2: the scenes in a list, one of them open beside it; in its place the voice of the story, or the page to import or copy the script. */
export function ScenesStep({ scenes, update, format, name, rename, place, storyboardId, voice }: ScenesStepProps) {
  const actions = useSceneActions(scenes, update, place, voice?.copyScene);
  const tools = useScriptTools(actions, place, scenes.length === 0);
  const index = openIndex(scenes, place.sceneId);
  const scene = tools.page === null ? scenes[index] : undefined;
  const view = voice?.view ?? null;
  const voiceRows = useMemo(() => (view === null ? undefined : sceneVoiceRows(scenes, view)), [scenes, view]);

  return (
    <div ref={actions.root} className="relative flex flex-col gap-3.5 pb-1 min-[56.25rem]:flex-row review-wide:h-full review-wide:min-h-0">
      {scenes.length === 0 ? null : (
        <SceneList
          scenes={scenes}
          format={format}
          current={tools.page === null ? index : -1}
          isOpen={place.isListOpen}
          onOpen={place.setListOpen}
          onSelect={(id) => tools.toScene(() => place.select(id))}
          onMove={actions.move}
          onAdd={() => tools.toScene(actions.add)}
          voiceRows={voiceRows}
        >
          {voice === undefined || storyboardId === undefined ? null : (
            <button ref={tools.linkOf('voice')} type="button" aria-expanded={tools.page === 'voice'} onClick={() => tools.toggle('voice')} className={`${TEXT_BUTTON} text-left`}>
              {voiceLinkWords(voiceRows ?? [])}
            </button>
          )}
          <button ref={tools.linkOf('script')} type="button" aria-expanded={tools.page === 'script'} onClick={() => tools.toggle('script')} className={`${TEXT_BUTTON} text-left`}>
            Import or copy the script
          </button>
        </SceneList>
      )}
      <div className={PANEL}>
        <div className="mx-auto flex max-w-[70rem] flex-col review-wide:h-full">
          <ImportNotices notices={scene === undefined ? [] : place.notices} onHide={tools.hideNotices} />
          {tools.page === 'voice' && voice !== undefined && storyboardId !== undefined && scenes.length > 0 ? (
            <VoicePanel storyboardId={storyboardId} scenes={scenes} voice={voice} onClose={tools.close} />
          ) : scene === undefined ? (
            <ScriptTools scenes={scenes} update={update} name={name} rename={rename} text={place.importText} onText={place.setImportText} onImported={tools.onImported} onFirstScene={actions.add} onClose={tools.close} />
          ) : (
            <OpenScene key={scene.id} scene={scene} position={index} scenes={scenes} format={format} update={update} actions={actions} voiceSeconds={voiceRows && fittingSeconds(voiceRows[index])} />
          )}
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {actions.announcement}
      </p>
    </div>
  );
}
