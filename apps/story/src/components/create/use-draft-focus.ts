'use client';

import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';

export interface DraftFocus {
  /** After the next drawing the title of this scene has the focus. */
  toTitle(sceneId: string): void;
  /** The same for *Start a scene here* of a sentence. */
  toStart(sentenceId: string): void;
  /** The same for the words of a sentence. */
  toWords(sentenceId: string): void;
}

/** How they are found: what stands in `data-draft`. */
export const draftTarget = {
  title: (sceneId: string): string => `title ${sceneId}`,
  start: (sentenceId: string): string => `start ${sentenceId}`,
  words: (sentenceId: string): string => `words ${sentenceId}`,
};

/** Gives the first title the focus when the scenes of a proposal are there: when `proposed` becomes another object. Null: nothing was proposed. */
export function useFirstTitleFocus(box: RefObject<HTMLElement | null>, proposed: object | null): void {
  const seen = useRef(proposed);
  useLayoutEffect(() => {
    if (seen.current === proposed) return;
    seen.current = proposed;
    if (proposed !== null) box.current?.querySelector<HTMLElement>(`[data-draft^="${draftTarget.title('')}"]`)?.focus();
  }, [box, proposed]);
}

/** The focus after a scene was started or joined, or words were corrected: what had it goes away. */
export function useDraftFocus(box: RefObject<HTMLElement | null>): DraftFocus {
  const wanted = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (wanted.current === null) return;
    const target = wanted.current;
    wanted.current = null;
    [...(box.current?.querySelectorAll<HTMLElement>('[data-draft]') ?? [])].find(({ dataset }) => dataset.draft === target)?.focus();
  });
  return useMemo(
    () => ({
      toTitle: (id) => void (wanted.current = draftTarget.title(id)),
      toStart: (id) => void (wanted.current = draftTarget.start(id)),
      toWords: (id) => void (wanted.current = draftTarget.words(id)),
    }),
    [],
  );
}
