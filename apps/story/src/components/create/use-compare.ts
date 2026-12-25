'use client';

import { useState } from 'react';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { versionKind } from '@/lib/version-kind';
import type { ComparedEdition } from './compare-variants';
import { compareCandidates, defaultCompareWith } from './storyboard-compare';

export interface CompareState {
  /** The other version; null while *Compare* is off. */
  compareWith: string | null;
  choose: (versionId: string | null) => void;
  /** There is another storyboard to compare with. */
  canCompare: boolean;
  toggle: () => void;
}

/** *Compare* of the shown version with another one of its variant or the key frames of `others`; off again once another version is shown. */
export function useCompare(versions: readonly StoryboardVersion[], shown: StoryboardVersion | null, others: readonly ComparedEdition[] = []): CompareState {
  const [state, setState] = useState<{ versionId: string; compareWith: string } | null>(null);
  const compareWith = state !== null && shown !== null && state.versionId === shown.id ? state.compareWith : null;
  // Drafts are not compared yet.
  const canShow = shown !== null && versionKind(shown) !== 'animated';
  const choose = (id: string | null) => setState(shown !== null && id !== null ? { versionId: shown.id, compareWith: id } : null);
  return {
    compareWith,
    choose,
    canCompare: canShow && (others.length > 0 || compareCandidates(versions, shown.id).length > 0),
    toggle: () => choose(compareWith === null && shown !== null ? (defaultCompareWith(versions, shown) ?? others[0]?.keyFramesId ?? null) : null),
  };
}
