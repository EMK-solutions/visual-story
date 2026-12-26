'use client';

import { useState } from 'react';
import { partsInUse, type SceneVoiceChange, type VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { TEXT_BUTTON } from './option-card';
import { OutOfDateVoice } from './OutOfDateVoice';
import { formatDuration } from './scene-list';
import { sceneSources, sharedWords } from './scene-sources';
import { useSceneVoiceChange } from './use-scene-voice-change';
import type { StoryVoiceState } from './use-story-voice';
import { playKey, useVoicePlayer } from './use-voice-player';
import { voiceStateWords } from './voice-words';
import { WordDifferences } from './WordDifferences';

export interface SceneVoiceBarProps {
  storyboardId: string;
  scene: StoryboardScene;
  scenes: readonly StoryboardScene[];
  row: SceneVoiceRow;
  view: VoiceView;
  changeScenes: StoryVoiceState['changeScenes'];
  /** Writes other words into the scene. */
  onSpeech: (speech: string) => void;
  /** Opens the Voice panel, to make or record. */
  onOpenVoice: () => void;
}

/** The time only where the head of the page does not give it: that of a voice which does not say the words. */
const playWords = (isPlaying: boolean, { state, voiceSeconds }: SceneVoiceRow): string => {
  if (isPlaying) return 'Stop';
  return state.kind === 'fits' ? 'Play' : `Play ${formatDuration(voiceSeconds ?? 0)}`;
};

/** What removing the voice in use takes away. A generated sound is deleted and was paid for, so it is asked first. */
const removalOf = ({ isOwn }: SceneVoiceRow): { words: string; question: string | null; change: SceneVoiceChange } =>
  isOwn
    ? { words: 'Remove from scene', question: null, change: { own: null } }
    : { words: 'Delete voice', question: 'Delete this generated voice?', change: { generated: null } };

function otherVoice({ isOwn, kept }: SceneVoiceRow): { words: string; change: SceneVoiceChange } | null {
  if (isOwn && kept === 'generated') return { words: 'Use the generated voice', change: { use: 'generated' } };
  return !isOwn && kept === 'own' ? { words: 'Use my voice', change: { use: 'own' } } : null;
}

/** The voice of the open scene, above its words: that there is one, where it comes from, to hear it and to take it away. */
export function SceneVoiceBar({ storyboardId, scene, scenes, row, view, changeScenes, onSpeech, onOpenVoice }: SceneVoiceBarProps) {
  const player = useVoicePlayer(storyboardId);
  const { message, change } = useSceneVoiceChange(changeScenes);
  const [isAsking, setAsking] = useState(false);
  const [isOpen, setOpen] = useState(false);
  const parts = partsInUse(view.voice, scene.id);
  const key = playKey.scene(scene.id);
  const hasVoice = parts.length > 0;
  const state = voiceStateWords(row);
  const removal = removalOf(row);
  const other = otherVoice(row);
  const canOpen = row.hasWords && (row.state.kind === 'out-of-date' || row.state.kind === 'differs');

  const apply = (next: SceneVoiceChange) => {
    player.stop(key);
    setAsking(false);
    setOpen(false);
    void change(scene.id, next);
  };
  const takeWords = (speech: string) => {
    setOpen(false);
    onSpeech(speech);
  };

  return (
    <div role="group" aria-label="Voice of this scene" className="flex shrink-0 flex-col gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-[13px] text-slate-700">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {hasVoice ? (
          <button type="button" aria-label={player.target === key ? 'Stop the voice' : 'Play the voice'} onClick={() => player.toggle(key, [parts])} className="min-h-8 rounded-md border border-slate-300 bg-white px-2.5 font-semibold text-slate-900 tabular-nums hover:bg-slate-100">
            <span aria-hidden>{player.target === key ? '■' : '▶'}</span> {playWords(player.target === key, row)}
          </button>
        ) : null}
        {canOpen ? (
          <button type="button" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)} className={`${TEXT_BUTTON} text-[13px] text-amber-800`}>
            {state.text}
          </button>
        ) : (
          <span className={state.isToDo ? 'text-amber-800' : ''}>{state.text}</span>
        )}
        <span className="ml-auto flex flex-wrap items-center gap-x-3">
          {other === null ? null : (
            <button type="button" onClick={() => apply(other.change)} className={`${TEXT_BUTTON} text-[13px]`}>
              {other.words}
            </button>
          )}
          <button type="button" onClick={onOpenVoice} className={`${TEXT_BUTTON} text-[13px]`}>
            {hasVoice ? 'All voice options' : 'Add voice'}
          </button>
          {hasVoice && !isAsking ? (
            <button type="button" onClick={() => (removal.question === null ? apply(removal.change) : setAsking(true))} className={`${TEXT_BUTTON} text-[13px]`}>
              {removal.words}
            </button>
          ) : null}
        </span>
      </div>
      {isAsking && removal.question !== null ? (
        <div className="flex flex-wrap items-center gap-x-3">
          <span>{removal.question}</span>
          <button type="button" onClick={() => apply(removal.change)} className={`${TEXT_BUTTON} text-[13px] font-semibold text-amber-800`}>
            Yes, delete
          </button>
          <button type="button" onClick={() => setAsking(false)} className={`${TEXT_BUTTON} text-[13px]`}>
            Keep it
          </button>
        </div>
      ) : null}
      {sceneSources(view.voice, scenes, scene.id).map(({ text, sharedWith }, index) => (
        <p key={`${index}-${text}`} className="break-words text-slate-600">
          {text + sharedWords(sharedWith)}
        </p>
      ))}
      {[message, player.message].map((words) =>
        words === null ? null : (
          <p key={words} role="alert" className="text-amber-800">
            {words}
          </p>
        ),
      )}
      {isOpen && row.state.kind === 'out-of-date' ? <OutOfDateVoice scene={scene} view={view} onKeep={() => apply({ acceptedText: scene.speech })} onRestore={takeWords} /> : null}
      {isOpen && row.state.kind === 'differs' ? <WordDifferences scene={scene} view={view} isRecordLocked={false} onUse={takeWords} onRecord={onOpenVoice} /> : null}
      <audio ref={player.audio} hidden data-testid="scene-voice-sound" />
    </div>
  );
}
