'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { StoryboardDoc, StoryboardMode } from '@/lib/storyboard-doc';
import { createOutcome, type CreateOutcome } from './create-outcome';
import { createVersion } from './studio-api';

export type CreateRunState =
  | { kind: 'idle' }
  | { kind: 'saving'; mode: StoryboardMode }
  | { kind: 'asking'; mode: StoryboardMode; startedAt: number }
  | { kind: 'done'; mode: StoryboardMode; outcome: CreateOutcome }
  | { kind: 'failed'; mode: StoryboardMode; message: string; outcome: CreateOutcome | null };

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
  start(mode: StoryboardMode): Promise<void>;
  clear(): void;
}

const NOT_SAVED = 'Your last changes are not saved, so nothing was made. Save them first (see the top of the page).';

/** One create run at a time: save, ask, show. After unmount nothing is set and `onKept` is not called. */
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

  const start = useCallback(
    async (mode: StoryboardMode): Promise<void> => {
      if (stateRef.current.kind === 'saving' || stateRef.current.kind === 'asking') return;
      const { storyboardId, flush, hasUnsaved } = optionsRef.current;
      set({ kind: 'saving', mode });
      await flush();
      if (hasUnsaved()) return set({ kind: 'failed', mode, message: NOT_SAVED, outcome: null });
      set({ kind: 'asking', mode, startedAt: Date.now() });
      try {
        const response = await createVersion(storyboardId, mode);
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
    [set],
  );

  const clear = useCallback(() => set({ kind: 'idle' }), [set]);

  return { state, kept, start, clear };
}
