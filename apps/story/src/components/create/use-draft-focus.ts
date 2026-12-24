'use client';

import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';

export interface DraftFocus {
  /** After the next drawing the title of this scene has the focus. */
  toTitle(sceneId: string): void;
  /** The same for *Start a scene here* of a sentence. */
  toStart(sentenceId: string): void;
}

/** How the two are found: what stands in `data-draft`. */
export const draftTarget = {
  title: (sceneId: string): string => `title ${sceneId}`,
  start: (sentenceId: string): string => `start ${sentenceId}`,
};

/** The focus after a scene was started or joined: the button that was pressed goes away with it. */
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
    }),
    [],
  );
}
