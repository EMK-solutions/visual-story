'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { FontId } from '@visual-flow/story-core';
import { checkTextFit } from '@/lib/measure/drift-dom';
import type { TextDrift } from '@/lib/measure/drift';
import type { LayoutChoice } from './use-layout-choice';

export interface TextFitAt { layout: LayoutChoice; snapshotId: string | null; font: FontId }

export interface TextFitState {
  /** The last check of this key frame in the shown layout and font; null: not checked. */
  current: readonly TextDrift[] | null;
  /** The last check of this key frame in the other layout, same font; null: none. */
  other: readonly TextDrift[] | null;
  isChecking: boolean;
  error: string | null;
  check: () => void;
}

const keyOf = (layout: LayoutChoice, snapshotId: string | null, font: FontId): string => `${layout}|${snapshotId}|${font}`;

/** The drift check of the stage under `root`, on demand; results kept per layout, key frame and font. */
export function useTextFit(
  root: RefObject<HTMLElement | null>,
  at: TextFitAt,
  read: (root: ParentNode) => Promise<TextDrift[]> = checkTextFit,
): TextFitState {
  const [results, setResults] = useState<Record<string, readonly TextDrift[]>>({});
  const [isChecking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const { layout, snapshotId, font } = at;
  const check = useCallback(() => {
    const element = root.current;
    if (element === null || snapshotId === null || isChecking) return;
    const key = keyOf(layout, snapshotId, font);
    setChecking(true);
    setError(null);
    read(element).then(
      (drifts) => {
        if (!isMounted.current) return;
        setResults((current) => ({ ...current, [key]: drifts }));
        setChecking(false);
      },
      (reason: unknown) => {
        if (!isMounted.current) return;
        setError(reason instanceof Error ? reason.message : String(reason));
        setChecking(false);
      },
    );
  }, [root, layout, snapshotId, font, isChecking, read]);

  const otherLayout: LayoutChoice = layout === 'stored' ? 'measured' : 'stored';
  return {
    current: results[keyOf(layout, snapshotId, font)] ?? null,
    other: results[keyOf(otherLayout, snapshotId, font)] ?? null,
    isChecking,
    error,
    check,
  };
}
