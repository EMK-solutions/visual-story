'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { FontId } from '@visual-flow/story-core';
import { checkTextFit } from '@/lib/measure/drift-dom';
import type { TextDrift } from '@/lib/measure/drift';
import type { LayoutChoice } from './use-layout-choice';

export interface TextFitAt {
  layout: LayoutChoice;
  snapshotId: string | null;
  font: FontId;
  /** Which edit of the author's the measured layout has (TM P7); the stored layout does not change with edits. Default 0. */
  edition?: number;
}

export interface TextFitState {
  /** The last check of this key frame in the shown layout and font; null: not checked. */
  current: readonly TextDrift[] | null;
  /** The last check of this key frame in the other layout, same font; null: none. */
  other: readonly TextDrift[] | null;
  isChecking: boolean;
  error: string | null;
  check: () => void;
}

const keyOf = (layout: LayoutChoice, snapshotId: string | null, font: FontId, edition: number): string => `${layout}|${snapshotId}|${font}|${layout === 'measured' ? edition : 0}`;

/**
 * The drift check of the stage under `root`, on demand; results kept per layout, key frame and font. A result is kept only
 * when the layout, the key frame and the font are still those the check started on (else it describes another drawing);
 * after unmount the check's signal is aborted and its result dropped.
 */
export function useTextFit(
  root: RefObject<HTMLElement | null>,
  at: TextFitAt,
  read: (root: ParentNode, signal: AbortSignal) => Promise<TextDrift[]> = checkTextFit,
): TextFitState {
  const [results, setResults] = useState<Record<string, readonly TextDrift[]>>({});
  const [isChecking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    alive.current = controller;
    return () => controller.abort();
  }, []);

  const { layout, snapshotId, font, edition = 0 } = at;
  const latestKey = useRef(keyOf(layout, snapshotId, font, edition));
  useEffect(() => {
    latestKey.current = keyOf(layout, snapshotId, font, edition);
  }, [layout, snapshotId, font, edition]);

  const check = useCallback(() => {
    const element = root.current;
    const signal = alive.current?.signal;
    if (element === null || signal === undefined || snapshotId === null || isChecking) return;
    const key = keyOf(layout, snapshotId, font, edition);
    setChecking(true);
    setError(null);
    const settle = (keep: () => void): void => {
      if (signal.aborted) return;
      setChecking(false);
      if (latestKey.current === key) keep();
    };
    read(element, signal).then(
      (drifts) => settle(() => setResults((current) => ({ ...current, [key]: drifts }))),
      (reason: unknown) => settle(() => setError(reason instanceof Error ? reason.message : String(reason))),
    );
  }, [root, layout, snapshotId, font, edition, isChecking, read]);

  const otherLayout: LayoutChoice = layout === 'stored' ? 'measured' : 'stored';
  return {
    current: results[keyOf(layout, snapshotId, font, edition)] ?? null,
    other: results[keyOf(otherLayout, snapshotId, font, edition)] ?? null,
    isChecking,
    error,
    check,
  };
}
