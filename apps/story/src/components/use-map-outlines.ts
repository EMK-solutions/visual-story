'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { projectOutlines, type OutlineDetail, type Project } from '@visual-flow/story-core';
import { loadOutlines, outlinesOf } from '@visual-flow/story-maps';
import { arePhotosLoading, projectPhotos, requestPhotos } from './photos';

export type OutlinesStatus = 'ready' | 'loading' | 'failed';

/** One file of outlines: a map at one level of detail. */
export interface NeededOutlines {
  mapId: string;
  detail: OutlineDetail;
}

/** A project does not change, so what it needs is found once, not in every frame. */
const needed = new WeakMap<Project, readonly NeededOutlines[]>();

function outlinesNeeded(project: Project): readonly NeededOutlines[] {
  const known = needed.get(project) ?? projectOutlines(project);
  needed.set(project, known);
  return known;
}

/** The level at which a story draws a map, from its first picture to its last. */
export const outlineDetail = (project: Project, mapId: string): OutlineDetail => outlinesNeeded(project).find((each) => each.mapId === mapId)?.detail ?? 'coarse';

/**
 * Files whose last request failed, by `keyOf`. Shared by all players and stages on the page, so one
 * *Try again* wakes every one of them, also the controls that wait beside the stage.
 */
const failed = new Set<string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const notify = (): void => listeners.forEach((listener) => listener());

/** Between the parts of a key, and between keys in one string, so that the same files are the same value on every render. */
const DETAIL_SEPARATOR = '@';
const SEPARATOR = ' ';
const keyOf = ({ mapId, detail }: NeededOutlines): string => `${mapId}${DETAIL_SEPARATOR}${detail}`;
const filesIn = (key: string): NeededOutlines[] =>
  (key === '' ? [] : key.split(SEPARATOR)).map((each) => {
    const [mapId = '', detail] = each.split(DETAIL_SEPARATOR);
    return { mapId, detail: detail === 'fine' ? 'fine' : 'coarse' };
  });

const photosIn = (key: string): string[] => (key === '' ? [] : key.split(SEPARATOR));
const isMissing = ({ mapId, detail }: NeededOutlines): boolean => !outlinesOf(mapId, detail);

function statusOf(files: readonly NeededOutlines[]): OutlinesStatus {
  const missing = files.filter(isMissing);
  if (missing.length === 0) return 'ready';
  return missing.some((file) => failed.has(keyOf(file))) ? 'failed' : 'loading';
}

/** Asks for the outlines that are missing. Players and stages do it by themselves, through `useMapOutlines`. */
export function requestOutlines(files: readonly NeededOutlines[]): void {
  for (const file of files.filter(isMissing)) {
    const key = keyOf(file);
    failed.delete(key);
    loadOutlines(file.mapId, file.detail).then(notify, () => {
      failed.add(key);
      notify();
    });
  }
  notify();
}

/**
 * Whether the outlines of every map of a project are loaded, and the photos of its countries. Asks
 * for the missing ones. A project without a map is ready at once. A photo that cannot be had keeps
 * nobody waiting, and `retry` does not ask for it again: its country shows its colour.
 */
export function useMapOutlines(project: Project | null): { status: OutlinesStatus; retry: () => void } {
  const key = project ? outlinesNeeded(project).map(keyOf).join(SEPARATOR) : '';
  const photoKey = project ? projectPhotos(project).join(SEPARATOR) : '';
  const read = (): OutlinesStatus => {
    const status = statusOf(filesIn(key));
    return status === 'ready' && arePhotosLoading(photosIn(photoKey)) ? 'loading' : status;
  };
  const status = useSyncExternalStore(subscribe, read, read);
  useEffect(() => {
    if (key !== '') requestOutlines(filesIn(key));
  }, [key]);
  useEffect(() => requestPhotos(photosIn(photoKey), notify), [photoKey]);
  const retry = useCallback(() => requestOutlines(filesIn(key)), [key]);
  return { status, retry };
}
