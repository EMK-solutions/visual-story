'use client';

import { movedText, removedText } from '@visual-flow/story-core';
import { useCallback, useState } from 'react';
import { reviseSpec, type ModelChoice, type ReviseSpecRequest, type RevisedSpecResponse } from './lab-api';

export interface SpecRevision {
  busy: boolean;
  status: string | null;
  /** Ask the model to revise the spec from the notes; resolves with its response (the spec text in `outline`), or the error. Never throws. */
  run: (request: ReviseSpecRequest, model: ModelChoice | null) => Promise<RevisedSpecResponse | Error>;
}

/** *Revise with notes*: spec + review notes → revised spec. */
export function useSpecRevision(): SpecRevision {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const run = useCallback(async (request: ReviseSpecRequest, model: ModelChoice | null) => {
    setBusy(true);
    setStatus(`Revising with ${model?.model ?? 'the default model'}… a local model can take a minute.`);
    try {
      const result = await reviseSpec(request, model);
      const tries = `${result.attempts} attempt${result.attempts === 1 ? '' : 's'}`;
      setStatus(revisionStatus(result, tries));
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

/** The status line: what happened, then one line per key snapshot that is gone or moved and per note the model could not carry out. */
export function revisionStatus(result: RevisedSpecResponse, tries: string): string {
  const head = !result.ok
    ? `${result.model}: the revision still has issues after ${tries}; the spec is unchanged: ${result.issues.join(' · ')}`
    : result.unchanged
      ? `${result.model}: nothing changed (${tries}, ${result.seconds} s).`
      : `${result.model}: revised in ${tries}, ${result.seconds} s. Changed key snapshots are back to "not reviewed".`;
  const skipped = result.notApplied.map((item) => `${item.partly === true ? 'Partly applied' : 'Not applied'}, ${item.where}: ${item.reason}`);
  // After a failure the spec is as it was, so nothing is gone or moved.
  const removed = result.ok ? result.removed.map(removedText) : [];
  const moved = result.ok ? result.moved.map(movedText) : [];
  return [head, ...removed, ...moved, ...skipped].join('\n');
}
