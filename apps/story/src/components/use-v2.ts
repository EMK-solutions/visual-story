'use client';

import { useEffect, useState } from 'react';
import type { Project } from '@visual-flow/story-core';

export interface V2Index {
  ids: ReadonlySet<string>;
  /** The version of each use case that the author marked best in the pattern gallery. */
  best: Partial<Record<string, 'v1' | 'v2'>>;
}

const EMPTY_INDEX: V2Index = { ids: new Set(), best: {} };

/** The use cases that have a mixed-mode v2 and their best versions, from `/api/use-cases/v2`. Empty until it answers. */
export function useV2Index(): V2Index {
  const [index, setIndex] = useState<V2Index>(EMPTY_INDEX);
  useEffect(() => {
    let live = true;
    fetch('/api/use-cases/v2')
      .then((response) => (response.ok ? (response.json() as Promise<{ ids?: string[]; best?: V2Index['best'] }>) : { ids: [], best: {} }))
      .then((data) => live && setIndex({ ids: new Set(data.ids ?? []), best: data.best ?? {} }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return index;
}

export type V2State = { status: 'idle' } | { status: 'loading' } | { status: 'ready'; project: Project; answer: unknown } | { status: 'failed' };

/** The v2 project of one use case; idle when `id` is null. */
export function useV2Project(id: string | null): V2State {
  const [state, setState] = useState<V2State>({ status: 'idle' });
  useEffect(() => {
    if (id === null) {
      setState({ status: 'idle' });
      return;
    }
    let live = true;
    setState({ status: 'loading' });
    fetch(`/api/use-cases/v2/${encodeURIComponent(id)}`)
      .then((response) => (response.ok ? (response.json() as Promise<{ project: Project; answer?: unknown }>) : Promise.reject(new Error(String(response.status)))))
      .then((data) => live && setState({ status: 'ready', project: data.project, answer: data.answer ?? null }))
      .catch(() => live && setState({ status: 'failed' }));
    return () => {
      live = false;
    };
  }, [id]);
  return state;
}
