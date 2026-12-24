'use client';

import { useMemo } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { partsInUse, type VoiceView } from '@/lib/story-voice';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { PAGE_BUTTON } from './page-field';
import { formatDuration } from './scene-list';
import { joinedSound, playKey, type VoicePlayer } from './use-voice-player';
import { VoiceSceneRow } from './VoiceSceneRow';

export interface VoiceSceneListProps {
  scenes: StoryboardScene[];
  /** One per scene, in the same order. */
  rows: readonly SceneVoiceRow[];
  view: VoiceView;
  /** Of the whole panel. */
  player: VoicePlayer;
}

/** The scenes of the script with the voice each one has, to be heard one by one or all in a row. */
export function VoiceSceneList({ scenes, rows, view, player }: VoiceSceneListProps) {
  const played = useMemo(() => scenes.map(({ id }) => partsInUse(view.voice, id)), [scenes, view]);
  const allSeconds = useMemo(() => joinedSound(played).transcript.durationSeconds, [played]);
  const isAll = player.target === playKey.all;
  return (
    <div className="flex flex-col gap-3">
      {allSeconds > 0 || isAll ? (
        <div className="flex flex-wrap items-center gap-3">
          {/* One button for both, so the focus stays on it. */}
          <button type="button" aria-label={isAll ? 'Stop playing' : undefined} onClick={() => player.toggle(playKey.all, played)} className={`${PAGE_BUTTON} w-fit`}>
            <span aria-hidden>{isAll ? '■' : '▶'}</span> {isAll ? 'Stop' : `Play all ${formatDuration(allSeconds)}`}
          </button>
          <span role="status" className="text-[13px] text-slate-600">
            {player.isLoading ? 'Loading the sound…' : ''}
          </span>
        </div>
      ) : null}
      <ol aria-label="Voice of the scenes" className="flex flex-col divide-y divide-slate-200 border-y border-slate-300">
        {scenes.map((scene, index) => (
          <VoiceSceneRow key={scene.id} scene={scene} position={index} row={rows[index]} isPlaying={player.target === playKey.scene(scene.id)} onPlay={() => player.toggle(playKey.scene(scene.id), [played[index]])} />
        ))}
      </ol>
    </div>
  );
}
