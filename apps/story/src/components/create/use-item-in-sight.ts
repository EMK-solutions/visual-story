'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';
import { scrollToShow } from './list-scroll';

/**
 * Keeps an item of a list in sight: the one with the focus, else the current one. Only the list scrolls, never the window
 * (`scrollIntoView` moves both). `layout` changes when the items take other places. The list must be positioned.
 */
export function useItemInSight(current: number, layout: string): RefObject<HTMLOListElement | null> {
  const list = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    const items = [...box.children] as HTMLElement[];
    const item = items.find((one) => one.contains(document.activeElement)) ?? items[current];
    if (item) box.scrollTop = scrollToShow({ top: item.offsetTop, height: item.offsetHeight }, { scrollTop: box.scrollTop, height: box.clientHeight });
  }, [current, layout]);
  return list;
}
