'use client';

import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { VoiceSceneRow } from './VoiceSceneRow';

export interface VoiceSceneListProps {
  scenes: StoryboardScene[];
  /** One per scene, in the same order. */
  rows: readonly SceneVoiceRow[];
}

/** The scenes of the script with the voice each one has. */
export function VoiceSceneList({ scenes, rows }: VoiceSceneListProps) {
  return (
    <ol aria-label="Voice of the scenes" className="flex flex-col divide-y divide-slate-200 border-y border-slate-300">
      {scenes.map((scene, index) => (
        <VoiceSceneRow key={scene.id} scene={scene} position={index} row={rows[index]} />
      ))}
    </ol>
  );
}
