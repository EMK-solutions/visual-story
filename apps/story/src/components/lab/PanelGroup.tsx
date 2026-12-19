'use client';

import { useState, type ReactNode } from 'react';

interface PanelGroupProps {
  title: string;
  /** The only group of its section starts open; the others start closed. */
  isOnly: boolean;
  /** The current item when this group holds it: the group opens for it, and names it while closed. */
  current: { id: string; label: string } | null;
  children: ReactNode;
}

/** One collapsible group inside a `PanelSection`: the second level of a left panel. */
export function PanelGroup({ title, isOnly, current, children }: PanelGroupProps) {
  const currentId = current?.id ?? null;
  const [open, setOpen] = useState(isOnly || currentId !== null);
  const [seenId, setSeenId] = useState(currentId);
  // Adjusted while rendering, not in an effect: a current item that arrives (a deep link) is never drawn hidden.
  if (seenId !== currentId) {
    setSeenId(currentId);
    if (currentId !== null) setOpen(true);
  }

  return (
    <div>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((was) => !was)}
          className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs text-slate-500 hover:bg-white hover:text-slate-800"
        >
          <span aria-hidden className={`text-[8px] text-slate-400 transition-transform ${open ? 'rotate-90' : ''}`}>
            ▶
          </span>
          <span className="shrink-0">{title}</span>
          {!open && current ? <span className="ml-auto truncate font-medium text-slate-700">{current.label}</span> : null}
        </button>
      </h3>
      <div hidden={!open}>{children}</div>
    </div>
  );
}
