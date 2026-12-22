'use client';

import type { ReactNode } from 'react';

export interface StudioTopBarProps {
  /** Back, name, steps and save state. */
  head: ReactNode;
  /** The step's action, or Review's controls; on the right. */
  children?: ReactNode;
}

/** The one row on top of every step of the studio. */
export function StudioTopBar({ head, children }: StudioTopBarProps) {
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
      {head}
      {children ? <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  );
}
