'use client';

import { useEffect, useState } from 'react';
import type { Project } from '@visual-flow/story-core';

/** The use cases that have a mixed-mode v2, from `/api/use-cases/v2`. Empty until it answers. */
export function useV2Ids(): ReadonlySet<string> {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let live = true;
    fetch('/api/use-cases/v2')
      .then((response) => (response.ok ? (response.json() as Promise<{ ids?: string[] }>) : { ids: [] }))
      .then((data) => live && setIds(new Set(data.ids ?? [])))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return ids;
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
