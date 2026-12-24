'use client';

import { useMemo } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { VoiceView } from '@/lib/story-voice';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { PAGE_BUTTON } from './page-field';
import { formatDuration } from './scene-list';
import { joinedScenes, useVoicePlayer } from './use-voice-player';
import { VoiceSceneRow } from './VoiceSceneRow';

export interface VoiceSceneListProps {
  storyboardId: string;
  scenes: StoryboardScene[];
  /** One per scene, in the same order. */
  rows: readonly SceneVoiceRow[];
  view: VoiceView;
}

/** The scenes of the script with the voice each one has, to be heard one by one or all in a row. */
export function VoiceSceneList({ storyboardId, scenes, rows, view }: VoiceSceneListProps) {
  const player = useVoicePlayer(storyboardId, scenes, view);
  const allSeconds = useMemo(() => joinedScenes(scenes, view).transcript.durationSeconds, [scenes, view]);
  const isAll = player.target === 'all';
  return (
    <div className="flex flex-col gap-3">
      {allSeconds > 0 || isAll ? (
        <div className="flex flex-wrap items-center gap-3">
          {/* One button for both, so the focus stays on it. */}
          <button type="button" aria-label={isAll ? 'Stop playing' : undefined} onClick={() => player.toggle('all')} className={`${PAGE_BUTTON} w-fit`}>
            <span aria-hidden>{isAll ? '■' : '▶'}</span> {isAll ? 'Stop' : `Play all ${formatDuration(allSeconds)}`}
          </button>
          <span role="status" className="text-[13px] text-slate-600">
            {player.isLoading ? 'Loading the sound…' : ''}
          </span>
        </div>
      ) : null}
      {player.message === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {player.message}
        </p>
      )}
      <ol aria-label="Voice of the scenes" className="flex flex-col divide-y divide-slate-200 border-y border-slate-300">
        {scenes.map((scene, index) => (
          <VoiceSceneRow key={scene.id} scene={scene} position={index} row={rows[index]} isPlaying={player.target === scene.id} onPlay={() => player.toggle(scene.id)} />
        ))}
      </ol>
      <audio ref={player.audio} hidden data-testid="voice-sound" />
    </div>
  );
}
