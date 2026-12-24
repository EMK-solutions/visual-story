'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { draftScenes, sentenceText, withProposal, type DraftSentence, type SceneDraft } from '@/lib/scene-draft';
import type { ProposalRequest } from '@/lib/scene-proposal';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { oneLine } from '@/lib/storyboard-scenes';
import { SCENE_LIMITS } from '@/lib/version-record';
import { NOT_PROPOSED, proposedWords, REPLACE_QUESTION, unusableWords, type ProposalSource } from './proposal-words';
import { askProposal } from './scene-proposal-api';
import type { SceneDraftState } from './use-scene-draft';

export interface ProposalOutcome {
  for: ProposalSource;
  /** What it cost, or why nothing came. */
  text: string;
  isFault: boolean;
}

export interface SceneProposalState {
  /** The model of the variant; left out: the default of the app. */
  model: ProposalRequest['model'];
  /** How many more scenes the storyboard has room for. */
  maxScenes: number;
  /** Null: no run. */
  run: { for: ProposalSource; startedAt: number } | null;
  /** The last end of a run. */
  outcome: ProposalOutcome | null;
  /** Asks the model and puts the scenes into the draft, after a question when the author made scenes there. Nothing while a run is under way. */
  propose(source: ProposalSource, sentences: readonly DraftSentence[], draft: SceneDraft, change: SceneDraftState['change']): Promise<void>;
  /** The draft of this page is gone: so is what was said about it, and an answer that still comes is thrown away. */
  clear(source: ProposalSource): void;
}

/** A run for this page is under way: its draft cannot be changed. */
export const isProposing = (proposal: SceneProposalState | undefined, source: ProposalSource): boolean => proposal?.run?.for === source;

/** The words of a sentence as they are sent. */
export const askedText = (sentence: DraftSentence, draft: SceneDraft): string => oneLine(sentenceText(sentence, draft));

const MAX_PAUSE_SECONDS = 3600;
const askedSentence = (sentence: DraftSentence, draft: SceneDraft): ProposalRequest['sentences'][number] => ({
  text: askedText(sentence, draft),
  pauseSeconds: Math.min(MAX_PAUSE_SECONDS, Math.max(0, sentence.pauseSeconds)),
  startsRecording: sentence.part !== null && sentence.isStart,
});

/** Where scenes start and what they are called. */
const outlineOf = (sentences: readonly DraftSentence[], draft: SceneDraft): string => JSON.stringify(draftScenes(sentences, draft).map(({ id, title }) => [id, title]));

/** The one run and how the last one ended. */
function useProposalRun() {
  const [run, setRun] = useState<SceneProposalState['run']>(null);
  const [outcome, setOutcome] = useState<ProposalOutcome | null>(null);
  const current = useRef<SceneProposalState['run']>(null);
  const isMounted = useRef(true);
  // Set again in the body: a Fast Refresh runs the cleanup and the effect of a page that stays, with its run.
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);
  /** Whether the answer of this run is still wanted. */
  const isWanted = useCallback((mine: SceneProposalState['run']): boolean => isMounted.current && current.current === mine, []);
  const begin = useCallback((source: ProposalSource): NonNullable<SceneProposalState['run']> => {
    const mine = { for: source, startedAt: Date.now() };
    current.current = mine;
    setRun(mine);
    setOutcome(null);
    return mine;
  }, []);
  const end = useCallback((next: ProposalOutcome | null): void => {
    current.current = null;
    setRun(null);
    setOutcome(next);
  }, []);
  return { run, outcome, setOutcome, current, isWanted, begin, end };
}

/** Asks a model for the scenes of a draft. It lives with the workspace, so a run goes on while another step is open; when the workspace goes away, the answer is thrown away. */
export function useSceneProposal({ settings, scenes }: Pick<StoryboardDoc, 'settings' | 'scenes'>): SceneProposalState {
  const { run, outcome, setOutcome, current, isWanted, begin, end } = useProposalRun();
  /** The scenes a proposal gave: while they are as they came, they can be replaced without a question. */
  const given = useRef<Partial<Record<ProposalSource, string>>>({});
  const model = settings.model ?? undefined;
  const maxScenes = Math.max(0, SCENE_LIMITS.scenes - scenes.length);
  const now = useRef({ goal: settings.goal, model, maxScenes });
  now.current = { goal: settings.goal, model, maxScenes };

  const propose = useCallback<SceneProposalState['propose']>(
    async (source, sentences, draft, change) => {
      if (current.current !== null) return;
      const outline = outlineOf(sentences, draft);
      const isUntouched = outline === outlineOf(sentences, { ...draft, starts: {}, titles: {} }) || outline === given.current[source];
      if (!isUntouched && !window.confirm(REPLACE_QUESTION)) return;
      const mine = begin(source);
      try {
        const answer = await askProposal({ sentences: sentences.map((sentence) => askedSentence(sentence, draft)), ...now.current });
        if (!isWanted(mine)) return;
        const { scenes: proposed } = answer;
        if (proposed === null) return end({ for: source, text: unusableWords(answer.costUsd), isFault: true });
        given.current[source] = outlineOf(sentences, withProposal(draft, sentences, proposed));
        change((latest) => withProposal(latest, sentences, proposed));
        end({ for: source, text: proposedWords(proposed.length, answer), isFault: false });
      } catch (error) {
        if (isWanted(mine)) end({ for: source, text: error instanceof Error ? error.message : NOT_PROPOSED, isFault: true });
      }
    },
    [current, isWanted, begin, end],
  );

  const clear = useCallback((source: ProposalSource): void => {
    delete given.current[source];
    if (current.current?.for === source) end(null);
    else setOutcome((last) => (last?.for === source ? null : last));
  }, [current, end, setOutcome]);

  return useMemo(() => ({ model, maxScenes, run, outcome, propose, clear }), [model, maxScenes, run, outcome, propose, clear]);
}
