'use client';

import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { StoryFormat } from '@/lib/story-format';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { madeWords } from './draft-words';
import { ImportNotices } from './ImportNotices';
import { OpenScene } from './OpenScene';
import { SceneList } from './SceneList';
import { ownRecordings } from './recording-words';
import type { ProposalSource } from './proposal-words';
import { ScriptPageLinks } from './ScriptPageLinks';
import { ScriptPagePanel, type StorySound } from './ScriptPagePanel';
import type { ScriptSplitProps } from './ScriptImport';
import { ScriptTools } from './ScriptTools';
import { SceneVoiceBar } from './SceneVoiceBar';
import type { StartFromRecordingsProps } from './StartFromRecordings';
import { openIndex, updateScene, type ScenesUpdate } from './scene-list';
import { useSceneActions } from './use-scene-actions';
import { useSceneVoiceRows } from './use-scene-voice-rows';
import type { SceneDraftState } from './use-scene-draft';
import type { SceneProposalState } from './use-scene-proposal';
import type { ScriptPlace } from './use-script-place';
import { useScriptTools } from './use-script-tools';
import type { SplitDraftState } from './use-split-draft';
import { hasWaiting, type RecordingsState } from './use-recordings';
import type { StoryVoiceState } from './use-story-voice';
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
  /** Given together with `voice`. */
  recordings?: RecordingsState;
  /** Scenes from recordings before they are in the script. Without it there is no way to them. */
  sceneDraft?: SceneDraftState;
  /** Scenes from a pasted script before they are in the script. Without it a script is only read in as it is. */
  splitDraft?: SplitDraftState;
  /** Asks a model for scenes. Without it none are proposed. */
  proposal?: SceneProposalState;
}

const NO_ROWS: readonly SceneVoiceRow[] = [];
const PANEL = 'relative min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-7 pt-4 pb-7 review-wide:min-h-0 review-wide:overflow-y-auto';

/** *Start from recordings* on the page of an empty storyboard. */
const startOf = ({ voice, recordings }: StorySound, button: StartFromRecordingsProps['button'], onStart: () => void): StartFromRecordingsProps => ({
  count: voice.view === null ? 0 : ownRecordings(voice.view.voice).length,
  hasTake: hasWaiting(recordings),
  button,
  onStart,
});

/** *Split into scenes* under the box with the script. */
const splitOf = (splitDraft: SplitDraftState, tools: ReturnType<typeof useScriptTools>): ScriptSplitProps => ({
  button: tools.linkOf('split'),
  onSplit: (text) => {
    splitDraft.open(text);
    tools.toggle('split');
  },
});

/** Opens the first of the scenes that were made from recordings or from a script, and says how many there are. */
const showMade = (place: ScriptPlace, tools: ReturnType<typeof useScriptTools>, actions: ReturnType<typeof useSceneActions>) => (sceneId: string, count: number, source: ProposalSource): void => {
  // The script in the box is in the scenes now.
  if (source === 'script') place.setImportText('');
  place.setNotices([madeWords(count, source)]);
  tools.toScene(() => actions.openAt(sceneId));
};

/** Step 2: the scenes in a list, one of them open beside it; in its place the voice of the story, new scenes from recordings or from a pasted script, or the page to import or copy the script. */
export function ScenesStep({ scenes, update, format, name, rename, place, storyboardId, voice, recordings, sceneDraft, splitDraft, proposal }: ScenesStepProps) {
  const actions = useSceneActions(scenes, update, place, voice?.copyScene);
  const tools = useScriptTools(actions, place, scenes.length === 0);
  const index = openIndex(scenes, place.sceneId);
  const scene = tools.page === null ? scenes[index] : undefined;
  const voiceRows = useSceneVoiceRows(scenes, voice?.view ?? null);
  const sound: StorySound | null = voice === undefined || recordings === undefined || storyboardId === undefined ? null : { storyboardId, scenes, voice, recordings };
  const toRecordings = sound === null || sceneDraft === undefined ? undefined : () => tools.toggle('recordings');
  const start = sound === null || toRecordings === undefined ? undefined : startOf(sound, tools.linkOf('recordings'), toRecordings);
  const split = splitDraft && splitOf(splitDraft, tools);
  const onSpeech = (id: string, speech: string) => update((current) => updateScene(current, id, { speech }));
  const voiceBar =
    scene === undefined || sound === null || sound.voice.view === null || voiceRows === undefined ? null : (
      <SceneVoiceBar
        storyboardId={sound.storyboardId}
        scene={scene}
        scenes={scenes}
        row={voiceRows[index]}
        view={sound.voice.view}
        changeScenes={sound.voice.changeScenes}
        onSpeech={(speech) => onSpeech(scene.id, speech)}
        onOpenVoice={() => tools.toggle('voice')}
      />
    );
  const pages = { tools, scenes, sound, rows: voiceRows ?? NO_ROWS, sceneDraft, splitDraft, proposal };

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
          <ScriptPageLinks tools={tools} voiceWords={sound === null ? null : voiceLinkWords(voiceRows ?? NO_ROWS, hasWaiting(sound.recordings))} />
        </SceneList>
      )}
      <div className={PANEL}>
        <div className="mx-auto flex max-w-[70rem] flex-col review-wide:h-full">
          <ImportNotices notices={scene === undefined ? [] : place.notices} onHide={tools.hideNotices} />
          <ScriptPagePanel {...pages} onSpeech={onSpeech} onMakeScenes={toRecordings} onMade={showMade(place, tools, actions)}>
            {scene === undefined ? (
              <ScriptTools scenes={scenes} update={update} name={name} rename={rename} text={place.importText} onText={place.setImportText} onImported={tools.onImported} onFirstScene={actions.add} start={start} split={split} onClose={tools.close} />
            ) : (
              <OpenScene key={scene.id} scene={scene} position={index} scenes={scenes} format={format} update={update} actions={actions} voiceSeconds={voiceRows && fittingSeconds(voiceRows[index])} voiceBar={voiceBar} />
            )}
          </ScriptPagePanel>
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {actions.announcement}
      </p>
    </div>
  );
}
