'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StoryboardDoc, StoryboardVersion } from '@/lib/storyboard-doc';
import { applyLook } from './studio-api';
import { NOT_SAVED, type CreateRunOptions } from './use-create-run';

/** `versionId`: the version it was asked for; when done, the new one. */
export type NewLookState =
  | { kind: 'idle' }
  | { kind: 'applying' }
  | { kind: 'failed'; versionId: string; message: string }
  | { kind: 'done'; versionId: string; newFaults: number };

export interface NewLook {
  state: NewLookState;
  /** Saves, then keeps version `versionId` in the look of the settings as a new version. Nothing while one is applied. */
  apply(versionId: string): Promise<void>;
  /** Takes away that a look was applied; a failure and one under way stay. */
  forget(): void;
}

/** The faults the new look has above those of its base; 0 when the base does not say how many it has. */
function newFaultsOf({ basedOn, input }: StoryboardVersion, doc: StoryboardDoc): number {
  const before = doc.versions.find(({ id }) => id === basedOn)?.input.run?.faults;
  return before === undefined ? 0 : Math.max(0, (input.run?.faults ?? 0) - before);
}

/** *Apply new look*: one at a time. After unmount nothing is set and `onKept` is not called. */
export function useNewLook(options: Omit<CreateRunOptions, 'editionId'>): NewLook {
  const [state, setState] = useState<NewLookState>({ kind: 'idle' });
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const isApplying = useRef(false);
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const ask = useCallback(async (versionId: string): Promise<NewLookState> => {
    const { storyboardId, flush, hasUnsaved } = optionsRef.current;
    await flush();
    if (hasUnsaved()) return { kind: 'failed', versionId, message: NOT_SAVED };
    try {
      const { doc, version } = await applyLook(storyboardId, versionId);
      if (isMounted.current) optionsRef.current.onKept(doc, version.id);
      return { kind: 'done', versionId: version.id, newFaults: newFaultsOf(version, doc) };
    } catch (error) {
      return { kind: 'failed', versionId, message: error instanceof Error ? error.message : 'The new look could not be applied.' };
    }
  }, []);

  const apply = useCallback(
    async (versionId: string): Promise<void> => {
      if (isApplying.current) return;
      isApplying.current = true;
      setState({ kind: 'applying' });
      const next = await ask(versionId);
      isApplying.current = false;
      if (isMounted.current) setState(next);
    },
    [ask],
  );
  const forget = useCallback(() => setState((now) => (now.kind === 'done' ? { kind: 'idle' } : now)), []);
  return useMemo(() => ({ state, apply, forget }), [state, apply, forget]);
}
