'use client';

import { useEffect, useRef, type FocusEvent, type RefObject } from 'react';

const isLost = (element: Element): boolean => !element.isConnected || element.matches(':disabled');

/**
 * When the control in a part of the page that has the focus goes away or is switched off, `box` gets the focus, so that
 * the keyboard goes on from there. Give the result to `onFocus` of the part.
 */
export function useLostFocus(box: RefObject<HTMLElement | null>): (event: FocusEvent) => void {
  const last = useRef<Element | null>(null);
  // After every drawing: only then it is known which controls are left.
  useEffect(() => {
    if (last.current === null || !isLost(last.current)) return;
    const focused = document.activeElement;
    if (focused === null || focused === document.body || focused === last.current) box.current?.focus({ preventScroll: true });
    last.current = null;
  });
  return (event) => {
    last.current = event.target;
  };
}
