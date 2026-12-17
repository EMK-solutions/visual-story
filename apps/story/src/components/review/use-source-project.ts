'use client';

import { useEffect, useState } from 'react';
import type { Project } from '@visual-flow/story-core';
import { fetchSourceProject } from './key-frames-api';

export type SourceProjectState = { project: Project } | { loading: true } | { failed: true };

const cache = new Map<string, Promise<Project>>();

function load(key: string): Promise<Project> {
  const known = cache.get(key);
  if (known) return known;
  const next = fetchSourceProject(key);
  cache.set(key, next);
  next.catch(() => cache.delete(key));
  return next;
}

/** The story of one source, fetched once for the whole page. Pass `null` to wait. */
export function useSourceProject(key: string | null): SourceProjectState {
  const [done, setDone] = useState<{ key: string; state: SourceProjectState } | null>(null);
  useEffect(() => {
    if (key === null) return;
    let live = true;
    load(key).then(
      (project) => live && setDone({ key, state: { project } }),
      () => live && setDone({ key, state: { failed: true } }),
    );
    return () => {
      live = false;
    };
  }, [key]);
  return key !== null && done?.key === key ? done.state : { loading: true };
}

/** For tests. */
export const clearSourceProjectCache = (): void => cache.clear();
