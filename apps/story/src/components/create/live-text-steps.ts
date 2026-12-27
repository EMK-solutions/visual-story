'use client';

import { createContext, useContext, useMemo } from 'react';
import type { TextStep } from '@visual-flow/story-core';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { textStepsOf } from '@/lib/version-text-edits';

/** The author's text edits as the page has them now (TE): newer than those a version was read with. */

/** The steps of a version; null: the page does not hold that version (another variant's), so those it was read with count. */
export type LiveTextSteps = (versionId: string) => readonly TextStep[] | null;

const NOT_HELD: LiveTextSteps = () => null;
export const LiveTextStepsContext = createContext<LiveTextSteps>(NOT_HELD);
export const useLiveTextSteps = (): LiveTextSteps => useContext(LiveTextStepsContext);

/** For the workspace: the steps of the versions of the open variant, the same function until the edits or the versions change. */
export function useDocTextSteps({ versions, textEdits }: Pick<StoryboardDoc, 'versions' | 'textEdits'>): LiveTextSteps {
  return useMemo(() => (versionId) => (versions.some(({ id }) => id === versionId) ? textStepsOf(textEdits, versionId) : null), [versions, textEdits]);
}

/** ' · 3 text edits'; '' without any. */
export const textEditsWords = (count: number): string => (count === 0 ? '' : ` · ${count} ${count === 1 ? 'text edit' : 'text edits'}`);
