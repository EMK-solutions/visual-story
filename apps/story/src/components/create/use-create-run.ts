'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RunAnswer } from '@/lib/run-lines';
import type { AgentMode, StoryboardDoc, StoryboardMode } from '@/lib/storyboard-doc';
import { createOutcome, type CreateOutcome } from './create-outcome';
import { createVersion, updateVersion, type CreateResponse } from './studio-api';

/** `endedAt`: when it reached the page (`Date.now()`). */
export interface FinishedAnswer extends RunAnswer {
  endedAt: number;
}

/** `estimateSeconds`: about how long one answer takes, as known when the run started; absent: not known. */
export type CreateRunState =
  | { kind: 'idle' }
  | { kind: 'saving'; mode: AgentMode; estimateSeconds?: number }
  | { kind: 'asking'; mode: AgentMode; startedAt: number; answers: readonly FinishedAnswer[]; estimateSeconds?: number }
  | { kind: 'done'; mode: AgentMode; outcome: CreateOutcome }
  | { kind: 'failed'; mode: AgentMode; message: string; outcome: CreateOutcome | null };

export interface CreateRunOptions {
  storyboardId: string;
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
  /** *Update storyboard*: the notes of version `basedOn`, as `start` does (save first, refuse when not saved). */
  update(basedOn: string): Promise<void>;
  clear(): void;
}

const NOT_SAVED = 'Your last changes are not saved, so nothing was made. Save them first (see the top of the page).';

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
    async (mode: AgentMode, ask: (storyboardId: string, onAnswer: (answer: RunAnswer) => void) => Promise<CreateResponse>, estimateSeconds?: number): Promise<void> => {
      if (stateRef.current.kind === 'saving' || stateRef.current.kind === 'asking') return;
      const { storyboardId, flush, hasUnsaved } = optionsRef.current;
      set({ kind: 'saving', mode, estimateSeconds });
      await flush();
      if (hasUnsaved()) return set({ kind: 'failed', mode, message: NOT_SAVED, outcome: null });
      set({ kind: 'asking', mode, startedAt: Date.now(), answers: [], estimateSeconds });
      try {
        const response = await ask(storyboardId, addAnswer);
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

  const start = useCallback((mode: StoryboardMode, estimateSeconds?: number) => run(mode, (id, onAnswer) => createVersion(id, mode, onAnswer), estimateSeconds), [run]);
  const update = useCallback((basedOn: string) => run('update', (id, onAnswer) => updateVersion(id, basedOn, onAnswer)), [run]);
  const clear = useCallback(() => set({ kind: 'idle' }), [set]);

  return { state, kept, start, update, clear };
}
