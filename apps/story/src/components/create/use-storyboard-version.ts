'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { editedVersion, type HandEdits } from './edited-version';
import { useLiveTextSteps } from './live-text-steps';
import { readVersion, type VersionAnswer } from './studio-api';

export type VersionView =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; version: StoryboardVersion; answer: string | null; project: Project | null; hand?: HandEdits | null };

type LoadedView = Exclude<VersionView, { status: 'ready' }> | ({ status: 'ready' } & VersionAnswer);
type Loaded = { key: string; view: LoadedView };
const LOADING: LoadedView = { status: 'loading' };

/** The version with the author's text edits: those the page holds, else those it was read with. The same object until one of them changes. */
function useEdited(view: LoadedView): VersionView {
  const live = useLiveTextSteps();
  const steps = view.status === 'ready' ? (live(view.version.id) ?? view.textSteps) : null;
  return useMemo(() => (view.status === 'ready' && steps !== null ? { status: view.status, version: view.version, ...editedVersion(view.project, view.answer, steps) } : (view as VersionView)), [view, steps]);
}

/** Reads one kept version of a storyboard, with the author's text edits laid over it; again when the version changes or on `retry`. Stale answers are dropped. Null: nothing is asked for, and it stays `loading`. */
export function useStoryboardVersion(storyboardId: string, versionId: string | null): VersionView & { retry(): void } {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${storyboardId}/${versionId}/${attempt}`;
  useEffect(() => {
    if (versionId === null) return;
    let isCurrent = true;
    readVersion(storyboardId, versionId).then(
      (answer) => isCurrent && setLoaded({ key, view: { status: 'ready', ...answer } }),
      (error: unknown) => isCurrent && setLoaded({ key, view: { status: 'failed', message: error instanceof Error ? error.message : 'The version could not be read.' } }),
    );
    return () => {
      isCurrent = false;
    };
  }, [storyboardId, versionId, key]);
  const retry = useCallback(() => {
    setLoaded(null);
    setAttempt((count) => count + 1);
  }, []);
  const view = useEdited(loaded !== null && loaded.key === key ? loaded.view : LOADING);
  return { ...view, retry };
}
