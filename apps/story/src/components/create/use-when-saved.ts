'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { StoryboardState } from './use-storyboard';

/** Runs `act` once every change of the script made so far is on the server; never when that does not happen. */
export type WhenSaved = (act: () => void) => void;

/** For what must stay until the script is saved. It saves at once; after a failure it waits for *Retry* or the next change. */
export function useWhenSaved({ save, flush, isSaved }: Pick<StoryboardState, 'save' | 'flush' | 'isSaved'>): WhenSaved {
  const waiting = useRef<(() => void)[]>([]);
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const settle = useCallback((): void => {
    // A storyboard that is gone from the server has nothing unsaved, but was not saved either.
    if (!isMounted.current || !isSaved()) return;
    const acts = waiting.current;
    waiting.current = [];
    acts.forEach((act) => act());
  }, [isSaved]);

  // A later save: after *Retry*, or together with another change.
  useEffect(settle, [save, settle]);

  return useCallback(
    (act) => {
      waiting.current = [...waiting.current, act];
      // Told here as well: the page may go to another variant in the drawing that shows *Saved*.
      void flush().then(settle);
    },
    [flush, settle],
  );
}
