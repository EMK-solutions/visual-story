'use client';

import { useRef } from 'react';
import type { DraftScene } from '@/lib/scene-draft';
import { DraftSceneBlock } from './DraftSceneBlock';
import { useDraftActions } from './use-draft-actions';
import { useDraftFocus } from './use-draft-focus';
import type { SceneDraftState } from './use-scene-draft';
import type { VoicePlayer } from './use-voice-player';

export interface DraftScenesProps {
  drafted: readonly DraftScene[];
  /** The name of a recording, by the id of its first sentence. */
  names: ReadonlyMap<string, string>;
  sceneDraft: Pick<SceneDraftState, 'draft' | 'change' | 'isMaking'>;
  player: VoicePlayer;
}

/** The new scenes, cut out of the sentences: the author starts and joins them, and gives them titles. */
export function DraftScenes({ drafted, names, sceneDraft, player }: DraftScenesProps) {
  const { draft, change, isMaking } = sceneDraft;
  const box = useRef<HTMLDivElement>(null);
  const focus = useDraftFocus(box);
  const actions = useDraftActions({ drafted, change, player, focus });
  if (drafted.length === 0) return null;
  return (
    <div ref={box} className="flex flex-col gap-6">
      {drafted.map((scene, index) => (
        <DraftSceneBlock key={scene.id} scene={scene} number={index + 1} draft={draft} names={names} target={player.target} isLocked={isMaking} actions={actions} />
      ))}
    </div>
  );
}
