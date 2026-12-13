'use client';

import { useSyncExternalStore } from 'react';

/** Kept outside the viewer, which is new for each story: the choice lasts until the page is reloaded. */
let isSoundOn = true;
const listeners = new Set<() => void>();

const read = (): boolean => isSoundOn;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function choose(isOn: boolean): void {
  isSoundOn = isOn;
  listeners.forEach((listener) => listener());
}

/** Whether stories are heard, for every player on the page. */
export function useSoundChoice(): [isOn: boolean, choose: (isOn: boolean) => void] {
  return [useSyncExternalStore(subscribe, read, () => true), choose];
}
