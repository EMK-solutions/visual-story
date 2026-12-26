'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Project } from '@visual-flow/story-core';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { readVersion } from './studio-api';

export type VersionView =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready'; version: StoryboardVersion; answer: string | null; project: Project | null };

type Loaded = { key: string; view: VersionView };

/** Reads one kept version of a storyboard; again when the version changes or on `retry`. Stale answers are dropped. Null: nothing is asked for, and it stays `loading`. */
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
  const view: VersionView = loaded !== null && loaded.key === key ? loaded.view : { status: 'loading' };
  return { ...view, retry };
}
