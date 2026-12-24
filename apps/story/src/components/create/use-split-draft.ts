'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { EMPTY_DRAFT, scriptSentences, type DraftSentence, type SceneDraft } from '@/lib/scene-draft';
import { useMakeScenes, type MakeScenesOptions } from './use-make-scenes';
import type { SceneDraftState } from './use-scene-draft';

export interface SplitDraftState extends SceneDraftState {
  /** Of the script that is divided; none without one. */
  sentences: readonly DraftSentence[];
  /** Begins with this script. The same text keeps the draft, another one starts a new one. */
  open(text: string): void;
}

export interface SplitDraftOptions extends Omit<MakeScenesOptions, 'onMade'> {
  /** The draft of a script is over: another one begins, or its scenes were made. */
  onOver: () => void;
}

interface Split {
  text: string;
  /** By the numbers of the sentences, which every script has: never used for another text. */
  draft: SceneDraft;
}

/** A pasted script that becomes scenes. It lives with the workspace: it stays through another step, not through a reload. */
export function useSplitDraft({ onOver, ...options }: SplitDraftOptions): SplitDraftState {
  const [split, setSplit] = useState<Split | null>(null);
  const latest = useRef(split);
  const over = useRef(onOver);
  over.current = onOver;
  const store = useCallback((next: Split | null): void => {
    latest.current = next;
    setSplit(next);
  }, []);
  const begin = (next: Split | null): void => {
    store(next);
    over.current();
  };
  const { isMaking, message, edit, make } = useMakeScenes({ ...options, onMade: () => begin(null) });

  const change = useCallback(
    (update: (draft: SceneDraft) => SceneDraft): void =>
      edit(() => {
        const { current } = latest;
        if (current !== null) store({ ...current, draft: update(current.draft) });
      }),
    [edit, store],
  );
  const open = (text: string): void => {
    if (latest.current?.text !== text) edit(() => begin({ text, draft: EMPTY_DRAFT }));
  };
  const text = split?.text ?? '';
  const sentences = useMemo(() => scriptSentences(text), [text]);
  return { draft: split?.draft ?? EMPTY_DRAFT, sentences, change, open, isMaking, message, make };
}
