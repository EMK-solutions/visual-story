'use client';

import { useCallback, useState } from 'react';
import { draftOutline, type DraftOutlineResponse, type ModelChoice } from './lab-api';

export interface OutlineDraft {
  busy: boolean;
  status: string | null;
  /** Ask the model for an outline; resolves with its response, or the error. Never throws. */
  run: (brief: string, model: ModelChoice | null) => Promise<DraftOutlineResponse | Error>;
}

/** Brief → outline requests, shared by *Draft outline* and *Rerun on…*. */
export function useOutlineDraft(): OutlineDraft {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const run = useCallback(async (brief: string, model: ModelChoice | null) => {
    setBusy(true);
    setStatus(`Drafting with ${model?.model ?? 'the default model'}… a local model can take a minute.`);
    try {
      const result = await draftOutline(brief, model);
      const tries = `${result.attempts} attempt${result.attempts === 1 ? '' : 's'}`;
      setStatus(
        result.ok
          ? `${result.model}: outline drafted in ${tries}, ${result.seconds} s. Generating its script…`
          : `${result.model}: the outline still has issues after ${tries}${result.outline ? '; the last draft is below' : ''}: ${result.issues.join(' · ')}`,
      );
      return result;
    } catch (error) {
      const failure = error instanceof Error ? error : new Error(String(error));
      setStatus(failure.message);
      return failure;
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, status, run };
}
