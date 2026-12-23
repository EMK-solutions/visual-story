'use client';

import { createContext, useContext } from 'react';

/** Whether the story has several variants; the marks are only of use then. */
export const SeveralVariants = createContext(false);

export const useSeveralVariants = (): boolean => useContext(SeveralVariants);

/** What a field counts for: `all` variants of the story, or only the open one. Nothing for a story with one. */
export function ScopeMark({ of }: { of: 'all' | 'this' }) {
  if (!useSeveralVariants()) return null;
  return <span className="shrink-0 rounded border border-slate-300 bg-slate-50 px-1.5 py-px text-xs font-normal text-slate-700">{of === 'all' ? 'All variants' : 'This variant'}</span>;
}
