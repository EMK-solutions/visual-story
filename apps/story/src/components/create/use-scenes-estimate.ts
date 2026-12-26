'use client';

import { useEffect, useRef, useState } from 'react';
import type { ScenesEstimate } from '@/lib/storyboard-estimate';
import { fetchScenesEstimate, type ScenesAsk } from './studio-api';

export type ScenesEstimateState = { status: 'none' } | { status: 'loading' } | { status: 'ready'; answer: ScenesEstimate } | { status: 'failed'; message: string };

/** How long the ticks must rest before the server is asked. */
export const ESTIMATE_DELAY_MS = 300;

const NONE: ScenesEstimateState = { status: 'none' };
const LOADING: ScenesEstimateState = { status: 'loading' };

/** Saves, then asks, 300 ms after the last tick. `none` and no request without an ask. An answer to an older ask is dropped. */
export function useScenesEstimate(storyboardId: string, editionId: string, ask: ScenesAsk | null, flush: () => Promise<void>): ScenesEstimateState {
  /** Two asks with the same words are the same ask. */
  const key = ask === null ? null : JSON.stringify([storyboardId, editionId, ask.basedOn, ...ask.sceneIds]);
  const [known, setKnown] = useState<{ key: string | null; state: ScenesEstimateState }>({ key: null, state: NONE });
  const askRef = useRef(ask);
  const flushRef = useRef(flush);
  askRef.current = ask;
  flushRef.current = flush;

  useEffect(() => {
    const asked = askRef.current;
    if (key === null || asked === null) return;
    let isCurrent = true;
    const set = (state: ScenesEstimateState): void => {
      if (isCurrent) setKnown({ key, state });
    };
    set(LOADING);
    const load = async (): Promise<void> => {
      try {
        await flushRef.current();
        // Ticked on during the save: the next ask is under way.
        if (isCurrent) set({ status: 'ready', answer: await fetchScenesEstimate(storyboardId, editionId, asked.sceneIds, asked.basedOn) });
      } catch (error) {
        set({ status: 'failed', message: error instanceof Error ? error.message : 'The estimate could not be read.' });
      }
    };
    const timer = setTimeout(() => void load(), ESTIMATE_DELAY_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [storyboardId, editionId, key]);

  if (key === null) return NONE;
  // The first render with a new ask comes before its effect: an estimate of the ask before must not stand there.
  return known.key === key ? known.state : LOADING;
}
