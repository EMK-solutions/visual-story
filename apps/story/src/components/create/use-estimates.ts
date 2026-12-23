'use client';

import { useEffect, useRef, useState } from 'react';
import type { EstimateAnswer } from '@/lib/storyboard-estimate';
import { fetchEstimates } from './studio-api';

export type EstimatesState = { status: 'loading' } | { status: 'ready'; answer: EstimateAnswer } | { status: 'failed'; message: string };

/** Flushes the autosave, then fetches; again when `refresh` changes. Stale answers are dropped. */
export function useEstimates(storyboardId: string, editionId: string, flush: () => Promise<void>, refresh: number): EstimatesState {
  const [state, setState] = useState<EstimatesState>({ status: 'loading' });
  const flushRef = useRef(flush);
  flushRef.current = flush;

  useEffect(() => {
    let isCurrent = true;
    setState({ status: 'loading' });
    flushRef.current()
      .then(() => fetchEstimates(storyboardId, editionId))
      .then((answer) => isCurrent && setState({ status: 'ready', answer }))
      .catch((error: unknown) => {
        if (isCurrent) setState({ status: 'failed', message: error instanceof Error ? error.message : 'The estimate could not be read.' });
      });
    return () => {
      isCurrent = false;
    };
  }, [storyboardId, editionId, refresh]);

  return state;
}
