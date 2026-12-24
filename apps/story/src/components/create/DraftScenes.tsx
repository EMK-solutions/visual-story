'use client';

import { useRef, useState } from 'react';
import { wordDifferences } from '@visual-flow/story-core';
import { sentenceText, type DraftScene, type SceneDraft } from '@/lib/scene-draft';
import { DraftSceneBlock } from './DraftSceneBlock';
import { correctionWords } from './draft-words';
import { useDraftActions } from './use-draft-actions';
import { useDraftFocus, useFirstTitleFocus } from './use-draft-focus';
import type { SceneDraftState } from './use-scene-draft';
import type { TypedWordsState } from './use-typed-words';
import type { VoicePlayer } from './use-voice-player';

export interface DraftScenesProps {
  drafted: readonly DraftScene[];
  /** The name of a recording, by the id of its first sentence; none for a written script. */
  names: ReadonlyMap<string, string>;
  sceneDraft: Pick<SceneDraftState, 'draft' | 'change' | 'isMaking'>;
  /** Left out: a written script, which has no sound. */
  player?: VoicePlayer;
  /** The last proposal that was put in: when another one comes, the first title gets the focus. */
  proposed?: object | null;
  /** The words in the field, counted already while they are typed. */
  typed: TypedWordsState;
}

/** Counted as the scene will count: another comma or capital, or a word that was only misheard a little, does not differ. */
function saysOtherWords(text: string, heard: string): boolean {
  const said = heard.split(' ').map((word, index) => ({ text: word, startSeconds: index, endSeconds: index + 1 }));
  return wordDifferences([text], said) > 0;
}

/** Corrected sentences whose sound says something else; a written one has no sound. */
const correctedCount = (drafted: readonly DraftScene[], draft: SceneDraft): number =>
  drafted.flatMap(({ sentences }) => sentences).filter((sentence) => sentence.part !== null && Object.hasOwn(draft.texts, sentence.id) && saysOtherWords(sentenceText(sentence, draft), sentence.heard)).length;

/** The new scenes, cut out of the sentences: the author starts and joins them, gives them titles, and corrects their words. */
export function DraftScenes({ drafted, names, sceneDraft, player, proposed = null, typed }: DraftScenesProps) {
  const { draft, change, isMaking } = sceneDraft;
  const box = useRef<HTMLDivElement>(null);
  const focus = useDraftFocus(box);
  useFirstTitleFocus(box, proposed);
  const [editingId, setEditing] = useState<string | null>(null);
  const actions = useDraftActions({ drafted, change, player, focus, setEditing, onType: typed.onType });
  const corrected = correctedCount(typed.drafted, typed.draft);
  if (drafted.length === 0) return null;
  return (
    // What gets the focus stops above the footer, which always covers the end of the page.
    <div ref={box} className="flex flex-col gap-6 [&_button]:scroll-mb-48 [&_input]:scroll-mb-48 [&_textarea]:scroll-mb-48">
      {drafted.map((scene, index) => (
        <DraftSceneBlock key={scene.id} scene={scene} number={index + 1} draft={draft} names={names} target={player?.target ?? null} editingId={editingId} isLocked={isMaking} actions={actions} />
      ))}
      {corrected === 0 ? null : <p className="text-sm text-slate-700">{correctionWords(corrected)}</p>}
    </div>
  );
}
