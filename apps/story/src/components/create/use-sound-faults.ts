'use client';

import { useEffect } from 'react';
import { PLAY_REFUSED } from '../use-media-playhead';
import type { JoinedSound } from './use-joined-sound';

/** Counts the sound as failed when its element cannot read or play it. `target`: the element, or what it stands in. */
export function useSoundFaults(target: HTMLElement | null, sound: JoinedSound): void {
  const fail = sound.status === 'ready' ? sound.fail : undefined;
  useEffect(() => {
    if (target === null || fail === undefined) return undefined;
    const onFault = ({ target: from }: Event) => {
      if (from instanceof HTMLMediaElement) fail();
    };
    // These events do not bubble, so they are caught on their way down.
    for (const name of ['error', PLAY_REFUSED]) target.addEventListener(name, onFault, true);
    return () => {
      for (const name of ['error', PLAY_REFUSED]) target.removeEventListener(name, onFault, true);
    };
  }, [target, fail]);
}
