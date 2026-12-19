'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** How long after the last keystroke an edit is applied. */
export const EDIT_DEBOUNCE_MS = 200;

export interface EditDrafts {
  /** What the inputs show while typing, by field key, until the edit is applied. */
  drafts: Readonly<Record<string, string>>;
  change(key: string, text: string): void;
  /** Applies every pending draft now (Enter, leaving a field). */
  commit(): void;
}

/**
 * The words being typed, kept in the part that shows them so a keystroke redraws only that part; the stage, the rail
 * and the layout see an edit once per pause (TM P7).
 */
export function useEditDrafts(apply: (key: string, text: string) => void, delay: number = EDIT_DEBOUNCE_MS): EditDrafts {
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({});
  const pending = useRef(new Map<string, string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const applyRef = useRef(apply);
  useEffect(() => {
    applyRef.current = apply;
  });

  const flush = useCallback((isMounted: boolean) => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    const entries = [...pending.current];
    pending.current.clear();
    if (isMounted && entries.length > 0) setDrafts({});
    for (const [key, text] of entries) applyRef.current(key, text);
  }, []);

  // An edit typed just before the part goes away is kept: the storage is written by `apply` itself.
  useEffect(() => () => flush(false), [flush]);

  const change = useCallback(
    (key: string, text: string) => {
      setDrafts((current) => ({ ...current, [key]: text }));
      pending.current.set(key, text);
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(() => flush(true), delay);
    },
    [delay, flush],
  );

  const commit = useCallback(() => flush(true), [flush]);
  return { drafts, change, commit };
}
