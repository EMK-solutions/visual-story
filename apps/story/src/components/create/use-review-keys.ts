'use client';

import { useEffect, useRef } from 'react';

export interface ReviewKeys {
  onStep: (by: 1 | -1) => void;
  onToggle: () => void;
  /** True when it did something. */
  onEscape: () => boolean;
  /** N; true when it did something. */
  onNote: () => boolean;
  /** B, with the code of the key pressed: the frame before shows while it is held. True when it can. */
  onBefore: (code: string) => boolean;
}

/** Where the keys belong to what is typed or chosen. */
const TYPING = 'input, textarea, select, [contenteditable="true"]';
/** What Space presses by itself. On a button that only picks a frame (`SPACE_PLAYS`) it plays; Enter presses that one. */
const PRESSED_BY_SPACE = 'button:not([data-space-plays]), a, summary';

/** For a button that picks a frame: a tile, a dot, ‹ and ›. */
export const SPACE_PLAYS = { 'data-space-plays': '' } as const;

const isIn = (target: EventTarget | null, selector: string): boolean => target instanceof Element && target.closest(selector) !== null;

/** True when the key did something. */
function handleKey(event: KeyboardEvent, { onStep, onToggle, onEscape, onNote, onBefore }: ReviewKeys): boolean {
  switch (event.key) {
    case 'ArrowRight':
    case 'PageDown':
      onStep(1);
      return true;
    case 'ArrowLeft':
    case 'PageUp':
      onStep(-1);
      return true;
    case ' ':
      if (isIn(event.target, PRESSED_BY_SPACE)) return false;
      // Held down, it plays or pauses once.
      if (!event.repeat) onToggle();
      return true;
    case 'Escape':
      // Held down, it goes out one level, not all of them.
      return !event.repeat && onEscape();
    case 'n':
    case 'N':
      return onNote();
    case 'b':
    case 'B':
      // The repeats of a held key start nothing anew.
      return event.repeat || onBefore(event.code);
    default:
      return false;
  }
}

/** Arrow keys, Space, Esc, N and B on the window, while `isOn`; none from a field, which handles its own *Esc*. */
export function useReviewKeys(keys: ReviewKeys, isOn: boolean): void {
  const keysRef = useRef(keys);
  keysRef.current = keys;
  useEffect(() => {
    if (!isOn) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // With Ctrl, Alt or Meta the key is the browser's (Alt+Left is *Back*), with Shift it selects text.
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || (event.shiftKey && event.key !== 'N' && event.key !== 'B')) return;
      if (isIn(event.target, TYPING)) return;
      if (handleKey(event, keysRef.current)) event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOn]);
}
