'use client';

import { useRef, useState } from 'react';
import { hasSameWords } from '@visual-flow/story-core';
import { sentenceText, type DraftScene, type SceneDraft } from '@/lib/scene-draft';
import { DraftSceneBlock } from './DraftSceneBlock';
import { correctionWords } from './draft-words';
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

/** How many sentences now say other words than the sound. Another comma or capital is no other word. */
const correctedCount = (drafted: readonly DraftScene[], draft: SceneDraft): number =>
  drafted.flatMap(({ sentences }) => sentences).filter((sentence) => Object.hasOwn(draft.texts, sentence.id) && !hasSameWords(sentenceText(sentence, draft), sentence.heard)).length;

/** The new scenes, cut out of the sentences: the author starts and joins them, gives them titles, and corrects their words. */
export function DraftScenes({ drafted, names, sceneDraft, player }: DraftScenesProps) {
  const { draft, change, isMaking } = sceneDraft;
  const box = useRef<HTMLDivElement>(null);
  const focus = useDraftFocus(box);
  const [editingId, setEditing] = useState<string | null>(null);
  const actions = useDraftActions({ drafted, change, player, focus, setEditing });
  const corrected = correctedCount(drafted, draft);
  if (drafted.length === 0) return null;
  return (
    <div ref={box} className="flex flex-col gap-6">
      {drafted.map((scene, index) => (
        <DraftSceneBlock key={scene.id} scene={scene} number={index + 1} draft={draft} names={names} target={player.target} editingId={editingId} isLocked={isMaking} actions={actions} />
      ))}
      {corrected === 0 ? null : <p className="text-sm text-slate-700">{correctionWords(corrected)}</p>}
    </div>
  );
}
