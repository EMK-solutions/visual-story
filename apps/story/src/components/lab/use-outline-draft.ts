'use client';

import { useCallback, useState } from 'react';
import { draftOutline, draftSpec, type DraftKind, type DraftOutlineResponse, type ModelChoice } from './lab-api';

export interface OutlineDraft {
  busy: boolean;
  status: string | null;
  /** Ask the model for a spec or an outline; resolves with its response (the text in `outline`), or the error. Never throws. */
  run: (brief: string, model: ModelChoice | null, kind: DraftKind) => Promise<DraftOutlineResponse | Error>;
}

/** Brief → spec or outline requests, shared by *Draft* and *Rerun on…*. */
export function useOutlineDraft(): OutlineDraft {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const run = useCallback(async (brief: string, model: ModelChoice | null, kind: DraftKind) => {
    const what = kind === 'spec' ? 'storyboard spec' : 'outline';
    const next = kind === 'spec' ? 'Showing its storyboard.' : 'Generating its script…';
    setBusy(true);
    setStatus(`Drafting with ${model?.model ?? 'the default model'}… a local model can take a minute.`);
    try {
      const result = kind === 'spec' ? await draftSpec(brief, model) : await draftOutline(brief, model);
      const tries = `${result.attempts} attempt${result.attempts === 1 ? '' : 's'}`;
      setStatus(
        result.ok
          ? `${result.model}: ${what} drafted in ${tries}, ${result.seconds} s. ${next}`
          : `${result.model}: the ${what} still has issues after ${tries}${result.outline ? '; the last draft is below' : ''}: ${result.issues.join(' · ')}`,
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
