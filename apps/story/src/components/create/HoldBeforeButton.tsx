'use client';

import type { KeyboardEvent, PointerEvent } from 'react';
import type { BaseVersion } from './use-base-version';
import type { HoldBefore } from './use-hold-before';

export interface HoldBeforeButtonProps {
  base: BaseVersion;
  /** The player rests on a frame. */
  isStill: boolean;
  hold: HoldBefore;
}

/** Why it is off, in words; null when it can be held. */
function offWords(base: BaseVersion, isStill: boolean): string | null {
  if (!isStill) return 'Pause to see the frame before.';
  if (base.status === 'loading') return `Version ${base.versionId} is loading.`;
  return base.status === 'failed' ? base.message : null;
}

const isPressKey = (key: string): boolean => key === ' ' || key === 'Enter';

/** *Hold to see before*: by pointer, by Space or Enter, and by the press of a screen reader. */
export function HoldBeforeButton({ base, isStill, hold }: HoldBeforeButtonProps) {
  const off = offWords(base, isStill);
  const onPointerDown = (event: PointerEvent) => {
    if (event.button === 0) hold.start({ kind: 'pointer' });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!isPressKey(event.key)) return;
    event.preventDefault();
    if (!event.repeat) hold.start({ kind: 'key', code: event.code });
  };
  return (
    <button
      type="button"
      disabled={off !== null}
      title={off ?? 'Hold this button or the key B'}
      aria-pressed={hold.isOn}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      // Else the button clicks by itself as the key goes up.
      onKeyUp={(event) => isPressKey(event.key) && event.preventDefault()}
      onClick={(event) => event.detail === 0 && hold.toggle()}
      onContextMenu={(event) => event.preventDefault()}
      className="shrink-0 touch-none rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-700 select-none hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      Hold to see before
    </button>
  );
}
