'use client';

import { useCallback, useState } from 'react';

/** Kept outside the viewer, which is new for each story: the choice lasts until the page is reloaded. */
let lastChoice = false;

/**
 * Whether this viewer plays without the waits for the speech. It opens with the last choice made on
 * the page; a later choice in another open viewer does not change it.
 */
export function useMotionOnly(): [isOn: boolean, choose: (isOn: boolean) => void] {
  const [isOn, setOn] = useState(() => lastChoice);
  const choose = useCallback((next: boolean) => {
    lastChoice = next;
    setOn(next);
  }, []);
  return [isOn, choose];
}
