'use client';

import type { ReactNode } from 'react';

interface PanelSectionProps {
  title: string;
  /** A short state shown next to the title, such as "3 sections · 12 beats". */
  meta?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

/** One collapsible step of the lab's side panel. */
export function PanelSection({ title, meta, open, onOpenChange, children }: PanelSectionProps) {
  return (
    <details
      open={open}
      onToggle={(event) => {
        const next = event.currentTarget.open;
        if (next !== open) onOpenChange(next);
      }}
      className="group rounded-md border border-slate-200 bg-slate-50/60"
    >
      <summary className="flex cursor-pointer select-none list-none items-center gap-2 px-2 py-1.5 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="text-[10px] text-slate-400 transition-transform group-open:rotate-90">
          ▶
        </span>
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">{title}</span>
        {meta ? <span className="ml-auto truncate text-xs text-slate-500">{meta}</span> : null}
      </summary>
      <div className="flex flex-col gap-2 px-2 pb-2">{children}</div>
    </details>
  );
}
