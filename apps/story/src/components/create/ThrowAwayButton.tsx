'use client';

import type { KeyboardEvent, ReactNode } from 'react';
import { TEXT_BUTTON } from './option-card';

/** Another recording can take the place of the dropped one under the same button: the second click of a double click, or Enter that is still held, would throw that away too. */
export function ThrowAwayButton({ onThrowAway, children }: { onThrowAway: () => void; children: ReactNode }) {
  const ignoreHeldKey = (event: KeyboardEvent): void => {
    if (event.repeat && event.key === 'Enter') event.preventDefault();
  };
  return (
    <button type="button" onKeyDown={ignoreHeldKey} onClick={({ detail }) => (detail > 1 ? undefined : onThrowAway())} className={TEXT_BUTTON}>
      {children}
    </button>
  );
}
