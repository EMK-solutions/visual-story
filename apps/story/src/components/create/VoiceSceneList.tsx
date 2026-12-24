'use client';

import { useMemo, useRef, useState } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { partsInUse, type VoiceView } from '@/lib/story-voice';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { PAGE_BUTTON } from './page-field';
import { formatDuration } from './scene-list';
import { useLostFocus } from './use-lost-focus';
import { useSceneVoiceChange } from './use-scene-voice-change';
import type { StoryVoiceState } from './use-story-voice';
import { joinedSound, playKey, type PlayedScenes, type VoicePlayer } from './use-voice-player';
import { VoiceSceneEntry } from './VoiceSceneEntry';

export interface VoiceSceneListProps {
  scenes: StoryboardScene[];
  /** One per scene, in the same order. */
  rows: readonly SceneVoiceRow[];
  view: VoiceView;
  /** Of the whole panel. */
  player: VoicePlayer;
  changeScenes: StoryVoiceState['changeScenes'];
  /** Recordings are being added, or wait for an answer. */
  isRecordLocked: boolean;
  /** Opens the page to record with this scene. */
  onRecord: (sceneId: string) => void;
  /** Writes other words into a scene. */
  onSpeech: (sceneId: string, speech: string) => void;
}

function PlayAll({ played, player }: { played: PlayedScenes; player: VoicePlayer }) {
  const allSeconds = useMemo(() => joinedSound(played).transcript.durationSeconds, [played]);
  const isAll = player.target === playKey.all;
  if (allSeconds === 0 && !isAll) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      {/* One button for both, so the focus stays on it. */}
      <button type="button" aria-label={isAll ? 'Stop playing' : undefined} onClick={() => player.toggle(playKey.all, played)} className={`${PAGE_BUTTON} w-fit`}>
        <span aria-hidden>{isAll ? '■' : '▶'}</span> {isAll ? 'Stop' : `Play all ${formatDuration(allSeconds)}`}
      </button>
      <span role="status" className="text-[13px] text-slate-600">
        {player.isLoading ? 'Loading the sound…' : ''}
      </span>
    </div>
  );
}

/** The scenes of the script with the voice each one has, to be heard one by one or all in a row, and to be changed. */
export function VoiceSceneList({ scenes, rows, view, player, changeScenes, isRecordLocked, onRecord, onSpeech }: VoiceSceneListProps) {
  const played = useMemo(() => scenes.map(({ id }) => partsInUse(view.voice, id)), [scenes, view]);
  const { message, change } = useSceneVoiceChange(changeScenes);
  /** The scene whose differing words are shown. */
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const onFocus = useLostFocus(list);
  return (
    <div className="flex flex-col gap-3">
      <PlayAll played={played} player={player} />
      {message === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {message}
        </p>
      )}
      <ol ref={list} tabIndex={-1} onFocus={onFocus} aria-label="Voice of the scenes" className="flex flex-col divide-y divide-slate-200 border-y border-slate-300 outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
        {scenes.map((scene, index) => (
          <VoiceSceneEntry
            key={scene.id}
            scene={scene}
            position={index}
            row={rows[index]}
            view={view}
            parts={played[index]}
            player={player}
            isRecordLocked={isRecordLocked}
            isOpen={openId === scene.id}
            onOpen={(isOpen) => setOpenId(isOpen ? scene.id : null)}
            onRecord={() => onRecord(scene.id)}
            onChange={(next) => void change(scene.id, next)}
            onSpeech={(speech) => onSpeech(scene.id, speech)}
          />
        ))}
      </ol>
    </div>
  );
}
