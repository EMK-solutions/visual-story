'use client';

import { useEffect, useRef } from 'react';

export interface ReviewKeys {
  onStep: (by: 1 | -1) => void;
  onToggle: () => void;
  /** True when it did something. */
  onEscape: () => boolean;
}

/** Where the keys belong to what is typed or chosen. */
const TYPING = 'input, textarea, select, [contenteditable="true"]';
/** What Space presses by itself. */
const PRESSED_BY_SPACE = 'button, a, summary';

const isIn = (target: EventTarget | null, selector: string): boolean => target instanceof Element && target.closest(selector) !== null;

/** True when the key did something. */
function handleKey(event: KeyboardEvent, { onStep, onToggle, onEscape }: ReviewKeys): boolean {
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
      onToggle();
      return true;
    case 'Escape':
      return onEscape();
    default:
      return false;
  }
}

/** Arrow keys, Space and Esc on the window, while `isOn`. */
export function useReviewKeys(keys: ReviewKeys, isOn: boolean): void {
  const keysRef = useRef(keys);
  keysRef.current = keys;
  useEffect(() => {
    if (!isOn) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // With Ctrl, Alt or Meta the key is the browser's: Alt+Left is *Back*.
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || isIn(event.target, TYPING)) return;
      if (handleKey(event, keysRef.current)) event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOn]);
}
