'use client';

import { useMemo, useRef } from 'react';
import type { DraftSentence } from '@/lib/scene-draft';
import { proposalProblem } from '@/lib/scene-proposal';
import { PAGE_BUTTON } from './page-field';
import { COST_NOT_ESTIMATED, ESTIMATING, FINDING, otherRunWords, PROPOSE, proposalCostWords, unnamedWhereWords, whereWords, WHAT_COMES, type ProposalSource } from './proposal-words';
import { RunNow } from './RunNow';
import { useElapsed } from './use-elapsed';
import { useLostFocus } from './use-lost-focus';
import { useProposalEstimate, type ProposalEstimateState } from './use-proposal-estimate';
import type { SceneDraftState } from './use-scene-draft';
import { askedText, type SceneProposalState } from './use-scene-proposal';

export interface ProposeScenesProps {
  source: ProposalSource;
  sentences: readonly DraftSentence[];
  sceneDraft: Pick<SceneDraftState, 'draft' | 'change' | 'isMaking'>;
  proposal: SceneProposalState;
}

interface Said {
  /** Beside the button. */
  cost: string;
  /** Under it: where the words go, and what comes back. */
  where: string;
  /** Why it cannot run now. */
  problem: string | null;
}

function saidOf(state: ProposalEstimateState, source: ProposalSource): Said {
  if (state.status === 'loading') return { cost: ESTIMATING, where: '', problem: null };
  if (state.status === 'failed') return { cost: COST_NOT_ESTIMATED, where: `${unnamedWhereWords(source)} ${WHAT_COMES}`, problem: null };
  const { estimate } = state;
  return { cost: proposalCostWords(estimate), where: `${whereWords(estimate, source)} ${WHAT_COMES}`.trim(), problem: estimate.problem };
}

/** Above the new scenes: a model says where they start and what they are called, with what that costs and where the words go. */
export function ProposeScenes({ source, sentences, sceneDraft, proposal }: ProposeScenesProps) {
  const { draft, change, isMaking } = sceneDraft;
  const { model, maxScenes, run, outcome, propose } = proposal;
  const box = useRef<HTMLElement>(null);
  const onFocus = useLostFocus(box);
  const { texts } = draft;
  const asked = useMemo(() => sentences.map((sentence) => askedText(sentence, { ticks: {}, starts: {}, titles: {}, texts })), [sentences, texts]);
  const tooMuch = proposalProblem(asked, maxScenes) ?? (run !== null && run.for !== source ? otherRunWords(run.for) : null);
  const canAsk = sentences.length > 1 && tooMuch === null;
  const estimate = useProposalEstimate(canAsk ? { chars: asked.join('').length, sentences: asked.length, model } : null);
  const seconds = useElapsed(run?.for === source ? run.startedAt : null);
  if (sentences.length < 2) return null;
  const said = saidOf(estimate, source);
  const problem = tooMuch ?? said.problem;
  return (
    <section ref={box} aria-label={PROPOSE} tabIndex={-1} onFocus={onFocus} className="flex flex-col gap-1 rounded outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
      {run?.for === source ? (
        <div className="flex min-h-[34px] items-center gap-2 text-sm text-slate-700">
          <RunNow words={FINDING} seconds={seconds} />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <button type="button" disabled={isMaking || problem !== null || estimate.status === 'loading'} onClick={() => void propose(source, sentences, draft, change)} className={PAGE_BUTTON}>
              {PROPOSE}
            </button>
            {problem === null ? <span className="text-sm text-slate-600">{said.cost}</span> : <span className="text-sm text-amber-800">{problem}</span>}
          </div>
          {problem !== null || said.where === '' ? null : <p className="text-[13px] text-slate-600">{said.where}</p>}
        </>
      )}
      {outcome?.for === source ? (
        <p role={outcome.isFault ? 'alert' : 'status'} className={`text-sm ${outcome.isFault ? 'text-amber-800' : 'text-slate-700'}`}>
          {outcome.text}
        </p>
      ) : null}
    </section>
  );
}
