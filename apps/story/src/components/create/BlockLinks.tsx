'use client';

import type { ReactNode } from 'react';

/** The look of a link button of a building-block tile. */
export const LINK = 'rounded border border-slate-300 px-1.5 py-0.5 text-xs text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

/** A titled row of link buttons: where a building block is used. */
export function BlockLinks({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-0.5">
      <p className="text-xs text-slate-500">{title}</p>
      <div className="flex flex-wrap gap-1">{children}</div>
    </div>
  );
}
