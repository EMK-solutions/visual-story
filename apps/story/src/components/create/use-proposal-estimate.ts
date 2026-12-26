'use client';

import { useEffect, useRef, useState } from 'react';
import type { ProposalEstimate } from '@/lib/scene-proposal';
import { fetchProposalEstimate, type ProposalAsk } from './scene-proposal-api';

export type ProposalEstimateState = { status: 'loading' } | { status: 'ready'; estimate: ProposalEstimate } | { status: 'failed' };

/** How long the words must rest before the server is asked. */
export const PROPOSAL_ESTIMATE_DELAY_MS = 500;

const LOADING: ProposalEstimateState = { status: 'loading' };

/** What a proposal costs, asked again when the size of the text or the model changes. Until then the last answer stays, so that a corrected word does not switch the button off. Null: not asked. */
export function useProposalEstimate(ask: ProposalAsk | null): ProposalEstimateState {
  const key = ask === null ? null : JSON.stringify(ask);
  const [state, setState] = useState(LOADING);
  const latest = useRef(ask);
  latest.current = ask;

  useEffect(() => {
    const asked = latest.current;
    if (key === null || asked === null) return;
    let isCurrent = true;
    const set = (next: ProposalEstimateState): void => {
      if (isCurrent) setState(next);
    };
    const load = (): Promise<void> => fetchProposalEstimate(asked).then((estimate) => set({ status: 'ready', estimate }), () => set({ status: 'failed' }));
    const timer = setTimeout(() => void load(), PROPOSAL_ESTIMATE_DELAY_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [key]);

  return state;
}
