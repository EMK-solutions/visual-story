'use client';

import { useCallback, useEffect, useState } from 'react';

export type HeldBy = { kind: 'pointer' } | { kind: 'key'; code: string } | { kind: 'press' };

/** Whether the version before is shown over the frame, and what holds it there. */
export interface HoldBefore {
  isOn: boolean;
  start: (by: HeldBy) => void;
  /** A press without pointer or key: on, or off again. */
  toggle: () => void;
}

/** Calls `end` when what holds is let go, or when the window can no longer tell; a press is ended by the next one. */
function useRelease(by: HeldBy | null, end: () => void): void {
  useEffect(() => {
    if (by === null || by.kind === 'press') return;
    const onKeyUp = (event: KeyboardEvent) => {
      // By the key itself: its letter can differ on the way up (Shift, another keyboard layout).
      if (by.kind === 'key' && event.code === by.code) end();
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden') end();
    };
    const pointerEnds = by.kind === 'pointer' ? (['pointerup', 'pointercancel'] as const) : [];
    pointerEnds.forEach((type) => window.addEventListener(type, end));
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', end);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      pointerEnds.forEach((type) => window.removeEventListener(type, end));
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', end);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [by, end]);
}

/** Held on the frame it was started on. Another frame, or `canHold` going, ends it for good. */
export function useHoldBefore(frameId: string, canHold: boolean): HoldBefore {
  const [held, setHeld] = useState<{ frameId: string; by: HeldBy } | null>(null);
  const isOn = canHold && held?.frameId === frameId;
  if (held !== null && !isOn) setHeld(null);
  const start = useCallback(
    (by: HeldBy) => {
      if (canHold) setHeld({ frameId, by });
    },
    [frameId, canHold],
  );
  const end = useCallback(() => setHeld(null), []);
  const toggle = () => (isOn ? end() : start({ kind: 'press' }));
  useRelease(isOn ? held.by : null, end);
  return { isOn, start, toggle };
}
