'use client';

import { useLayoutEffect, useState, type RefObject } from 'react';
import type { FramePart } from '@visual-flow/story-core';
import type { Rect } from './popup-place';

export interface Placed {
  left: number;
  top: number;
  maxHeight: number | undefined;
}

type Box = FramePart['box'];
type PlaceIn = (part: Rect | null, size: Pick<Rect, 'width' | 'height'>, room: Rect) => Pick<Rect, 'left' | 'top'>;

const START: Placed = { left: 0, top: 0, maxHeight: undefined };

/** A part in window pixels. */
function partRect(box: Box, view: DOMRect): Rect {
  return { left: view.left + box.x * view.width, top: view.top + box.y * view.height, width: box.width * view.width, height: box.height * view.height };
}

/** The place in the section the pop-up stands in; null while there is no picture. */
function placeOf(popup: HTMLElement, box: Box | null, placeIn: PlaceIn): Placed | null {
  const section = popup.closest('section');
  const room = section?.querySelector('.review-room')?.getBoundingClientRect();
  const view = (section?.querySelector('.review-viewport') ?? section?.querySelector('.review-picture'))?.getBoundingClientRect();
  if (!section || !room || !view) return null;
  // Higher than the room, it scrolls inside.
  const size = { width: popup.offsetWidth, height: Math.min(popup.offsetHeight, room.height) };
  const { left, top } = placeIn(box && partRect(box, view), size, room);
  const origin = section.getBoundingClientRect();
  return { left: left - origin.left, top: top - origin.top, maxHeight: room.height };
}

/** Placed before it is seen, and again when the part, the pop-up or the room changes. `box`: the part, in shares of what the animation shows in; null: none. */
export function usePopupPlace(root: RefObject<HTMLDivElement | null>, box: Box | null, placeIn: PlaceIn): Placed {
  const [placed, setPlaced] = useState(START);
  useLayoutEffect(() => {
    const popup = root.current;
    if (!popup) return;
    const place = () => {
      const next = placeOf(popup, box, placeIn);
      if (next) setPlaced((last) => (last.left === next.left && last.top === next.top && last.maxHeight === next.maxHeight ? last : next));
    };
    place();
    const sizes = new ResizeObserver(place);
    sizes.observe(popup);
    const room = popup.closest('section')?.querySelector('.review-room');
    if (room) sizes.observe(room);
    return () => sizes.disconnect();
  }, [root, box, placeIn]);
  return placed;
}
