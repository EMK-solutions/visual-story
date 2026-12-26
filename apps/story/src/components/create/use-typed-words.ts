'use client';

import { useMemo, useState } from 'react';
import { draftScenes, withText, type DraftScene, type DraftSentence, type SceneDraft } from '@/lib/scene-draft';

/** The words in the field of a sentence, not kept yet. */
export interface TypedWords {
  sentence: DraftSentence;
  text: string;
}

export interface TypedWordsState {
  /** Null: the field is closed. */
  onType: (typed: TypedWords | null) => void;
  /** The draft and its scenes as they will be when the field is left now. */
  draft: SceneDraft;
  drafted: readonly DraftScene[];
}

/** What the page says about a correction is said while it is typed: when the field is left by a press on a button, nothing appears that would move the button. */
export function useTypedWords(sentences: readonly DraftSentence[], draft: SceneDraft, drafted: readonly DraftScene[]): TypedWordsState {
  const [typed, onType] = useState<TypedWords | null>(null);
  return useMemo(() => {
    if (typed === null) return { onType, draft, drafted };
    const next = withText(draft, typed.sentence, typed.text);
    return { onType, draft: next, drafted: draftScenes(sentences, next) };
  }, [typed, sentences, draft, drafted]);
}
