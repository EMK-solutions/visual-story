'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { StoryboardState } from './use-storyboard';

/** Runs `act` once every change of the script made so far is on the server; never when that does not happen. */
export type WhenSaved = (act: () => void) => void;

/** For what must stay until the script is saved. It saves at once; after a failure it waits for *Retry* or the next change. */
export function useWhenSaved({ save, flush, hasUnsaved }: Pick<StoryboardState, 'save' | 'flush' | 'hasUnsaved'>): WhenSaved {
  const waiting = useRef<(() => void)[]>([]);
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const settle = useCallback((): void => {
    // Without the page there is no saver, and nothing would count as unsaved.
    if (!isMounted.current || hasUnsaved()) return;
    const acts = waiting.current;
    waiting.current = [];
    acts.forEach((act) => act());
  }, [hasUnsaved]);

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
