'use client';

import { useEffect, useRef } from 'react';

/** How often a visible page looks. */
export const LOOK_EVERY_MS = 15_000;

/** Calls `look` when the page gets the focus or is seen again, and at times while it is visible. One look at a time; a failed one says nothing, the next one tries again. */
export function useOutsideLook(look: () => Promise<void>): void {
  const lookRef = useRef(look);
  lookRef.current = look;
  useEffect(() => {
    let isLooking = false;
    const lookNow = async (): Promise<void> => {
      if (isLooking || document.visibilityState === 'hidden') return;
      isLooking = true;
      try {
        await lookRef.current();
      } catch {
        // See above.
      }
      isLooking = false;
    };
    const start = (): void => void lookNow();
    const timer = setInterval(start, LOOK_EVERY_MS);
    window.addEventListener('focus', start);
    document.addEventListener('visibilitychange', start);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', start);
      document.removeEventListener('visibilitychange', start);
    };
  }, []);
}
