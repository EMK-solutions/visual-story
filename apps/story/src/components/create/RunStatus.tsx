'use client';

import { useEffect, useRef } from 'react';
import { formatElapsed } from './create-outcome';
import type { CreateRunState } from './use-create-run';
import { useElapsed } from './use-elapsed';

export interface RunStatusProps {
  state: Extract<CreateRunState, { kind: 'saving' | 'asking' }>;
}

const ASKING = { 'key-frames': 'Creating a storyboard…', animated: 'Creating an animated draft…', update: 'Updating the storyboard…' } as const;

/** The run under way, in the place of the update menu. */
export function RunStatus({ state }: RunStatusProps) {
  const chip = useRef<HTMLDivElement>(null);
  const elapsed = useElapsed(state.kind === 'asking' ? state.startedAt : null);
  // The menu button that the chip replaces had the focus.
  useEffect(() => {
    if (document.activeElement === document.body) chip.current?.focus();
  }, []);
  return (
    <div ref={chip} tabIndex={-1} className="flex gap-1 rounded-md border border-slate-300 bg-slate-50 px-3 py-1 text-sm text-slate-800">
      <span role="status">{state.kind === 'saving' ? 'Saving your changes…' : ASKING[state.mode]}</span>
      {/* Outside the live region: else it is read out each second. */}
      {state.kind === 'asking' && <span className="tabular-nums">{formatElapsed(elapsed)}</span>}
    </div>
  );
}
