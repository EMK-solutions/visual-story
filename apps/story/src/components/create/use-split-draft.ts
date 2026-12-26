'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { EMPTY_DRAFT, scriptSentences, type DraftSentence, type SceneDraft } from '@/lib/scene-draft';
import { useMakeScenes, type MakeScenesOptions } from './use-make-scenes';
import type { SceneDraftState } from './use-scene-draft';
import type { WhenSaved } from './use-when-saved';

export interface SplitDraftState extends SceneDraftState {
  /** Of the script that is divided; none without one. */
  sentences: readonly DraftSentence[];
  /** Begins with this script. The same text keeps the draft, another one starts a new one. */
  open(text: string): void;
}

export interface SplitDraftOptions extends Omit<MakeScenesOptions, 'onMade'> {
  /** The draft of the scenes stays until the script with them is saved. */
  whenSaved: WhenSaved;
  /** The draft of a script is over: another one begins, or its scenes were made. */
  onOver: () => void;
}

interface Split {
  text: string;
  /** By the numbers of the sentences, which every script has: never used for another text. */
  draft: SceneDraft;
}

/** A pasted script that becomes scenes. It lives with the workspace: it stays through another step, not through a reload. */
export function useSplitDraft({ whenSaved, onOver, ...options }: SplitDraftOptions): SplitDraftState {
  const [split, setSplit] = useState<Split | null>(null);
  const latest = useRef(split);
  const over = useRef(onOver);
  over.current = onOver;
  const store = useCallback((next: Split | null): void => {
    latest.current = next;
    setSplit(next);
  }, []);
  const { isMaking, message, edit, make } = useMakeScenes({
    ...options,
    onMade: () => {
      const made = latest.current;
      over.current();
      whenSaved(() => {
        // Opened again meanwhile, it is another object and stays.
        if (latest.current === made) store(null);
      });
    },
  });

  const change = useCallback(
    (update: (draft: SceneDraft) => SceneDraft): void =>
      edit(() => {
        const { current } = latest;
        if (current !== null) store({ ...current, draft: update(current.draft) });
      }),
    [edit, store],
  );
  const open = (text: string): void =>
    edit(() => {
      const { current } = latest;
      if (current?.text === text) return store({ ...current });
      store({ text, draft: EMPTY_DRAFT });
      over.current();
    });
  const text = split?.text ?? '';
  const sentences = useMemo(() => scriptSentences(text), [text]);
  return { draft: split?.draft ?? EMPTY_DRAFT, sentences, change, open, isMaking, message, notKept: null, make };
}
