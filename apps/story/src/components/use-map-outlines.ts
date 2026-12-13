'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { projectMaps, type Project } from '@visual-flow/story-core';
import { loadOutlines, outlinesOf } from '@visual-flow/story-maps';

export type OutlinesStatus = 'ready' | 'loading' | 'failed';

/**
 * Maps whose last request failed. Shared by all players and stages on the page, so one
 * *Try again* wakes every one of them, also the controls that wait beside the stage.
 */
const failed = new Set<string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const notify = (): void => listeners.forEach((listener) => listener());

function statusOf(mapIds: readonly string[]): OutlinesStatus {
  const missing = mapIds.filter((id) => !outlinesOf(id));
  if (missing.length === 0) return 'ready';
  return missing.some((id) => failed.has(id)) ? 'failed' : 'loading';
}

/** Asks for the outlines that are missing. Players and stages do it by themselves, through `useMapOutlines`. */
export function requestOutlines(mapIds: readonly string[]): void {
  for (const id of mapIds.filter((each) => !outlinesOf(each))) {
    failed.delete(id);
    loadOutlines(id).then(notify, () => {
      failed.add(id);
      notify();
    });
  }
  notify();
}

/** Between ids in one string, so that the same maps are the same value on every render. */
const SEPARATOR = ' ';
const idsIn = (key: string): string[] => (key === '' ? [] : key.split(SEPARATOR));

/** Whether the outlines of every map of a project are loaded. Asks for the missing ones. A project without a map is ready at once. */
export function useMapOutlines(project: Project | null): { status: OutlinesStatus; retry: () => void } {
  const key = project ? projectMaps(project).join(SEPARATOR) : '';
  const read = (): OutlinesStatus => statusOf(idsIn(key));
  const status = useSyncExternalStore(subscribe, read, read);
  useEffect(() => {
    if (key !== '') requestOutlines(idsIn(key));
  }, [key]);
  const retry = useCallback(() => requestOutlines(idsIn(key)), [key]);
  return { status, retry };
}
