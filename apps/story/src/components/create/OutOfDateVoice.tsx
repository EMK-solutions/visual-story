'use client';

import { useMemo } from 'react';
import { compareWords } from '@visual-flow/story-core';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { generatedText, type VoiceView } from '@/lib/story-voice';
import { DifferenceText } from './DifferenceText';
import { TEXT_BUTTON } from './option-card';
import { PAGE_BUTTON } from './page-field';
import { shownPieces } from './shown-pieces';

export interface OutOfDateVoiceProps {
  scene: StoryboardScene;
  view: VoiceView;
  /** Keeps the voice for the words the scene has now. */
  onKeep: () => void;
  /** Writes the words of the voice back into the scene. */
  onRestore: (speech: string) => void;
}

/** Only the words count, so the times are invented: one word right after the other. */
const asSpoken = (text: string) => (text.match(/\S+/g) ?? []).map((word, index) => ({ text: word, startSeconds: index, endSeconds: index + 1 }));

/** The script of a scene beside the words its generated voice was made from, and the two ways to settle it without a new voice. */
export function OutOfDateVoice({ scene, view, onKeep, onRestore }: OutOfDateVoiceProps) {
  const { id, speech } = scene;
  const made = generatedText(view.voice, id);
  const pieces = useMemo(() => shownPieces(compareWords(speech, asSpoken(made))), [speech, made]);
  return (
    <div className="flex flex-col gap-2 pt-1 pb-3 text-sm text-slate-800">
      <p className="text-[13px] text-slate-600">Struck through: only in the script now. Underlined: only in the voice.</p>
      <DifferenceText pieces={pieces} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={onKeep} className={PAGE_BUTTON}>
          Keep this voice
        </button>
        <button type="button" onClick={() => onRestore(made)} className={TEXT_BUTTON}>
          Go back to the voice&apos;s text
        </button>
      </div>
      <p className="text-[13px] text-slate-600">Keeping it leaves your text as it is. Going back replaces the scene&apos;s text.</p>
    </div>
  );
}
