'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { answerTextFields, withTextEdits } from '@visual-flow/story-core';
import type { AnswerTextField } from '@visual-flow/story-core';
import { browserStorage, nextEdits, readEdits, splitEdits, writeEdits } from '@/lib/text-edits/edit-store';
import type { EditAction, EditMap, StaleEdit } from '@/lib/text-edits/edit-store';

export interface TextEditsState {
  /** An edit key and an answer: the story can be edited here. */
  isEnabled: boolean;
  /** `answerTextFields(stored)`; [] when not enabled. */
  fields: readonly AnswerTextField[];
  /** The stored answer with the live edits; the stored answer itself (the same object) when there are none. */
  answer: unknown;
  live: Readonly<Record<string, string | number>>;
  stale: readonly StaleEdit[];
  /** How many live edits. */
  count: number;
  /** +1 each time the edits change (read from storage, set, reset, discarded): a layout follows. */
  revision: number;
  /** `now()` when the author last changed the edits; null after a read from storage and before any change. */
  appliedAt: number | null;
  /** The last refusal or storage problem; null after a change that worked. */
  notice: string | null;
  setText(key: string, text: string): void;
  /** Back to the stored words. */
  reset(key: string): void;
  discardAll(): void;
  /** One stale edit, or all of them. */
  discardStale(key?: string): void;
}

interface Options {
  storage?: Storage | null;
  now?: () => number;
}

const NO_EDITS: EditMap = {};

/** The local text edits of one story: read from `localStorage` after mount, written at every change (TM P7). Never sent anywhere. */
export function useTextEdits(editKey: string | null, stored: unknown, options?: Options): TextEditsState {
  const isEnabled = editKey !== null && stored !== undefined && stored !== null;
  const fields = useMemo(() => (isEnabled ? answerTextFields(stored) : []), [isEnabled, stored]);
  const [edits, setEdits] = useState<EditMap>(NO_EDITS);
  const [revision, setRevision] = useState(0);
  const [appliedAt, setAppliedAt] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const editsRef = useRef<EditMap>(NO_EDITS);
  const optionStorage = options?.storage;
  const optionNow = options?.now;
  const storageOf = useCallback((): Storage | null => (optionStorage !== undefined ? optionStorage : browserStorage()), [optionStorage]);

  // Read after mount, never during render: the server markup and the first client render have no edits.
  useEffect(() => {
    const read = isEnabled && editKey !== null ? readEdits(storageOf(), editKey) : { edits: NO_EDITS, notice: null };
    editsRef.current = read.edits;
    setEdits(read.edits);
    setNotice(read.notice);
    if (Object.keys(read.edits).length > 0) setRevision((current) => current + 1);
  }, [editKey, isEnabled, storageOf]);

  const { live, stale } = useMemo(() => splitEdits(fields, edits), [fields, edits]);
  const answer = useMemo(() => (Object.keys(live).length === 0 ? stored : withTextEdits(stored, live)), [stored, live]);

  const act = useCallback(
    (action: EditAction) => {
      if (!isEnabled || editKey === null) return;
      const outcome = nextEdits(fields, editsRef.current, action);
      if (outcome.kind === 'notice') setNotice(outcome.notice);
      if (outcome.kind !== 'change') return;
      const problem = writeEdits(storageOf(), editKey, outcome.edits);
      editsRef.current = outcome.edits;
      setEdits(outcome.edits);
      setRevision((current) => current + 1);
      setAppliedAt((optionNow ?? (() => performance.now()))());
      setNotice(problem);
    },
    [editKey, fields, isEnabled, optionNow, storageOf],
  );
  const setText = useCallback((key: string, text: string) => act({ type: 'set', key, text }), [act]);
  const reset = useCallback((key: string) => act({ type: 'reset', key }), [act]);
  const discardAll = useCallback(() => act({ type: 'discardAll' }), [act]);
  const discardStale = useCallback((key?: string) => act(key === undefined ? { type: 'discardStale' } : { type: 'discardStale', key }), [act]);

  return { isEnabled, fields, answer, live, stale, count: Object.keys(live).length, revision, appliedAt, notice, setText, reset, discardAll, discardStale };
}
