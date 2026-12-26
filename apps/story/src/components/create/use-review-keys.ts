'use client';

import { useEffect, useRef } from 'react';
import { isPanelKey } from '../panel-keys';
import { SPACE_PLAYS } from '../space-plays';
import { shortcutKey } from './shortcut-key';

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

/** Where the keys belong to what is typed or chosen. A checkbox and the time slider of the player leave them to the page. */
const TYPING = 'input:not([type="checkbox"], [type="range"]), textarea, select, [contenteditable="true"]';
/** What Space presses by itself. On a button that only picks a frame (`SPACE_PLAYS`) it plays; Enter presses that one. */
const PRESSED_BY_SPACE = 'button:not([data-space-plays]), input[type="checkbox"], a, summary';

export { SPACE_PLAYS };

const isIn = (target: EventTarget | null, selector: string): boolean => target instanceof Element && target.closest(selector) !== null;

/** True when the key did something. */
function handleKey(event: KeyboardEvent, { onStep, onToggle, onEscape, onNote, onBefore }: ReviewKeys): boolean {
  switch (shortcutKey(event)) {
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
      return onNote();
    case 'b':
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
      if (isPanelKey(event) || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.shiftKey && !['n', 'b'].includes(shortcutKey(event))) return;
      if (isIn(event.target, TYPING)) return;
      if (handleKey(event, keysRef.current)) event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOn]);
}
