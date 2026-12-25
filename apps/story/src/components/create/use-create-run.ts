'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RunAnswer } from '@/lib/run-lines';
import type { AgentMode, StoryboardDoc, StoryboardMode } from '@/lib/storyboard-doc';
import { createOutcome, type CreateOutcome } from './create-outcome';
import { createScenes, createVersion, updateVersion, type CreateResponse, type ScenesAsk } from './studio-api';

/** `endedAt`: when it reached the page (`Date.now()`). */
export interface FinishedAnswer extends RunAnswer {
  endedAt: number;
}

/** What is known of a run when it starts. */
interface RunFacts {
  /** About how long one answer takes; absent: not known. */
  estimateSeconds?: number;
  /** How many scenes are made; absent for a run of the whole story and for an update. */
  scenes?: number;
}

export type CreateRunState =
  | { kind: 'idle' }
  | ({ kind: 'saving'; mode: AgentMode } & RunFacts)
  | ({ kind: 'asking'; mode: AgentMode; startedAt: number; answers: readonly FinishedAnswer[] } & RunFacts)
  | { kind: 'done'; mode: AgentMode; outcome: CreateOutcome }
  | { kind: 'failed'; mode: AgentMode; message: string; outcome: CreateOutcome | null };

export interface CreateRunOptions {
  storyboardId: string;
  /** The variant the version is made for. */
  editionId: string;
  flush: () => Promise<void>;
  hasUnsaved: () => boolean;
  /** A version was kept: the server's document and the version's id. */
  onKept: (doc: StoryboardDoc, versionId: string) => void;
}

export interface CreateRun {
  state: CreateRunState;
  /** How many versions this run kept so far; the estimates refresh on it. */
  kept: number;
  start(mode: StoryboardMode, estimateSeconds?: number): Promise<void>;
  /** Key frames, or animated scenes, for the scenes of `ask`, as `start` does. */
  startScenes(ask: ScenesAsk, estimateSeconds?: number): Promise<void>;
  /** *Update storyboard*: the notes of version `basedOn`, as `start` does (save first, refuse when not saved). */
  update(basedOn: string): Promise<void>;
  clear(): void;
}

/** It saves or asks. */
export const isRunning = ({ state }: Pick<CreateRun, 'state'>): boolean => state.kind === 'saving' || state.kind === 'asking';

/** Why nothing was asked: the server would work with an older storyboard. */
export const NOT_SAVED = 'Your last changes are not saved, so nothing was made. Save them first (see the top of the page).';

/** One create or update run at a time: save, ask, show. After unmount nothing is set and `onKept` is not called. */
export function useCreateRun(options: CreateRunOptions): CreateRun {
  const [state, setState] = useState<CreateRunState>({ kind: 'idle' });
  const [kept, setKept] = useState(0);
  const optionsRef = useRef(options);
  const stateRef = useRef(state);
  const isMounted = useRef(true);
  optionsRef.current = options;

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const set = useCallback((next: CreateRunState) => {
    stateRef.current = next;
    if (isMounted.current) setState(next);
  }, []);

  const addAnswer = useCallback(
    (answer: RunAnswer) => {
      const now = stateRef.current;
      if (now.kind === 'asking') set({ ...now, answers: [...now.answers, { ...answer, endedAt: Date.now() }] });
    },
    [set],
  );

  const run = useCallback(
    async (mode: AgentMode, ask: (storyboardId: string, editionId: string, onAnswer: (answer: RunAnswer) => void) => Promise<CreateResponse>, facts: RunFacts = {}): Promise<void> => {
      if (stateRef.current.kind === 'saving' || stateRef.current.kind === 'asking') return;
      const { storyboardId, editionId, flush, hasUnsaved } = optionsRef.current;
      set({ kind: 'saving', mode, ...facts });
      await flush();
      if (hasUnsaved()) return set({ kind: 'failed', mode, message: NOT_SAVED, outcome: null });
      set({ kind: 'asking', mode, startedAt: Date.now(), answers: [], ...facts });
      try {
        const response = await ask(storyboardId, editionId, addAnswer);
        const outcome = createOutcome(response);
        if (response.saved === null) return set({ kind: 'failed', mode, message: outcome.problem ?? 'Nothing was made.', outcome });
        if (!isMounted.current) return;
        optionsRef.current.onKept(response.saved.doc, response.saved.version.id);
        setKept((count) => count + 1);
        set({ kind: 'done', mode, outcome });
      } catch (error) {
        set({ kind: 'failed', mode, message: error instanceof Error ? error.message : 'Nothing was made.', outcome: null });
      }
    },
    [set, addAnswer],
  );

  const start = useCallback((mode: StoryboardMode, estimateSeconds?: number) => run(mode, (id, editionId, onAnswer) => createVersion(id, editionId, mode, onAnswer), { estimateSeconds }), [run]);
  const startScenes = useCallback(
    (ask: ScenesAsk, estimateSeconds?: number) => run(ask.mode, (id, editionId, onAnswer) => createScenes(id, editionId, ask, onAnswer), { estimateSeconds, scenes: ask.sceneIds.length }),
    [run],
  );
  const update = useCallback((basedOn: string) => run('update', (id, editionId, onAnswer) => updateVersion(id, editionId, basedOn, onAnswer)), [run]);
  const clear = useCallback(() => set({ kind: 'idle' }), [set]);

  return { state, kept, start, startScenes, update, clear };
}
