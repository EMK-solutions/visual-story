'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface TopBarMenuProps {
  label: ReactNode;
  isPrimary?: boolean;
  /** The content of the box; `close` shuts it and puts the focus back on the button. */
  children: (close: () => void) => ReactNode;
}

const PLAIN = 'border-slate-300 text-slate-700 hover:bg-slate-50';
const PRIMARY = 'border-slate-900 bg-slate-900 font-medium text-white hover:bg-slate-700';

/** A button of the top bar that opens a box under it. Closes on the button, on *Esc* and on a click outside. */
export function TopBarMenu({ label, isPrimary = false, children }: TopBarMenuProps) {
  const [isOpen, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const boxId = useId();
  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    // On the document, before the page's keys on the window: wherever the focus is, an open menu closes first.
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
      // A focus that is elsewhere on the page stays there.
      if (document.activeElement === document.body || root.current?.contains(document.activeElement)) button.current?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // The page's keys (arrows, Page Up and Down, Space) act on the box, not on the frame behind it.
    if (isOpen && event.key !== 'Escape') event.stopPropagation();
  };
  return (
    <div ref={root} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? boxId : undefined}
        onClick={() => setOpen(!isOpen)}
        className={`flex items-center gap-1 rounded-md border px-3 py-1 text-sm ${isPrimary ? PRIMARY : PLAIN}`}
      >
        {label}
        <span aria-hidden>▾</span>
      </button>
      {/* Focusable, so that a click on its text keeps the keys inside. */}
      {isOpen && (
        <div id={boxId} tabIndex={-1} className="absolute top-full right-0 z-30 mt-1 max-h-[70dvh] w-[28rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-md border border-slate-300 bg-white p-3 shadow-lg outline-none">
          {children(close)}
        </div>
      )}
    </div>
  );
}
