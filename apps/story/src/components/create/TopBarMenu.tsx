'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';

export interface TopBarMenuProps {
  label: ReactNode;
  isPrimary?: boolean;
  /** The button's accessible name; the label is then only a sign: no ▾ and no border. */
  name?: string;
  /** Where the button stands in the row: the box goes the other way. Default `right`. */
  side?: 'left' | 'right';
  /** Takes the focus when it comes on the page. */
  takesFocus?: boolean;
  /** A small box for a few short actions. */
  isNarrow?: boolean;
  /** The content of the box; `close` shuts it and puts the focus back on the button. */
  children: (close: () => void) => ReactNode;
}

const FRAMED = 'flex items-center gap-1 rounded-md border px-3 py-1 text-sm';
const SIGN = 'flex size-11 items-center justify-center rounded-md text-lg text-slate-700 hover:bg-slate-100';
const PLAIN = 'border-slate-300 text-slate-700 hover:bg-slate-50';
const PRIMARY = 'border-slate-900 bg-slate-900 font-medium text-white hover:bg-slate-700';

/** While open, keeps the focus in the box when the control that had it goes away or is switched off: from the page's body the keys would act on the frame behind. */
function useFocusKept(box: RefObject<HTMLDivElement | null>, isOpen: boolean) {
  useEffect(() => {
    const element = box.current;
    if (!isOpen || !element) return;
    const keep = () => {
      const active = document.activeElement;
      if (active === null || active === document.body || (element.contains(active) && active.matches(':disabled'))) element.focus({ preventScroll: true });
    };
    const changes = new MutationObserver(keep);
    changes.observe(element, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
    return () => changes.disconnect();
  }, [box, isOpen]);
}

/** While open, closes on *Esc* and on a click or a focus outside `root`. */
function useClosing(root: RefObject<HTMLDivElement | null>, isOpen: boolean, onOutside: () => void, onEscape: () => void) {
  const acts = useRef({ onOutside, onEscape });
  acts.current = { onOutside, onEscape };
  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) acts.current.onOutside();
    };
    // On the document, before the page's keys on the window: wherever the focus is, an open menu closes first.
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      acts.current.onEscape();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [root, isOpen]);
}

/** From the button to the right; in a small window as wide as the window, as there is no room beside the button. */
const LEFT = 'left-0 max-md:fixed max-md:inset-x-4 max-md:top-auto max-md:w-auto max-md:max-w-none';

/** A button of the top bar that opens a box under it. Closes on the button, on *Esc*, and on a click or a focus outside. */
export function TopBarMenu({ label, isPrimary = false, name, isNarrow = false, side = 'right', takesFocus = false, children }: TopBarMenuProps) {
  const [isOpen, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const boxId = useId();
  useFocusKept(box, isOpen);
  const tookFocus = useRef(!takesFocus);
  useEffect(() => {
    if (!tookFocus.current) button.current?.focus();
    tookFocus.current = true;
  }, []);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  useClosing(root, isOpen, () => setOpen(false), close);
  const onKeyDown = (event: KeyboardEvent) => {
    // The page's keys (arrows, Page Up and Down, Space) act on the box, not on the frame behind it.
    if (isOpen && event.key !== 'Escape') event.stopPropagation();
  };
  return (
    <div ref={root} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        aria-label={name}
        title={name}
        aria-expanded={isOpen}
        aria-controls={isOpen ? boxId : undefined}
        onClick={() => setOpen(!isOpen)}
        className={name === undefined ? `${FRAMED} ${isPrimary ? PRIMARY : PLAIN}` : SIGN}
      >
        {name === undefined ? label : <span aria-hidden>{label}</span>}
        {name === undefined ? <span aria-hidden>▾</span> : null}
      </button>
      {/* Focusable, so that a click on its text keeps the keys inside. */}
      {isOpen && (
        <div ref={box} id={boxId} tabIndex={-1} className={`absolute top-full ${side === 'left' ? LEFT : 'right-0'} z-30 mt-1 max-h-[70dvh] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-md border border-slate-300 bg-white shadow-lg outline-none ${isNarrow ? 'w-44 p-1.5' : 'w-[28rem] p-3'}`}>
          {children(close)}
        </div>
      )}
    </div>
  );
}
