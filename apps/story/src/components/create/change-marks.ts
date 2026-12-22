import type { KeyFrameChangeKind } from '@visual-flow/story-core';

/** How a frame's change is marked, in *Compare* and in the band. */
export const CHANGE_MARKS: Readonly<Record<KeyFrameChangeKind, { text: string; className: string }>> = {
  changed: { text: 'Changed', className: 'bg-amber-100 text-amber-900' },
  same: { text: 'Same', className: 'bg-slate-100 text-slate-700' },
  new: { text: 'New', className: 'bg-emerald-100 text-emerald-900' },
  gone: { text: 'Gone', className: 'bg-rose-100 text-rose-900' },
};
