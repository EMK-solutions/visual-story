'use client';

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { FramePart } from '@visual-flow/story-core';
import { NoteEditor, type NoteEditorProps } from './NoteEditor';
import { popupPlace, type Rect } from './popup-place';

export interface NotePopupProps extends NoteEditorProps {
  /** The selected part, in shares of what the animation shows in; null: the frame, its scene or the story. */
  box: FramePart['box'] | null;
  onDone: () => void;
}

interface Placed {
  left: number;
  top: number;
  maxHeight: number | undefined;
}

const START: Placed = { left: 0, top: 0, maxHeight: undefined };

/** A part in window pixels. */
function partRect(box: FramePart['box'], view: DOMRect): Rect {
  return { left: view.left + box.x * view.width, top: view.top + box.y * view.height, width: box.width * view.width, height: box.height * view.height };
}

/** The place in the section the pop-up stands in; null while there is no picture. */
function placeOf(popup: HTMLElement, box: NotePopupProps['box']): Placed | null {
  const section = popup.closest('section');
  const room = section?.querySelector('.review-room')?.getBoundingClientRect();
  const view = (section?.querySelector('.review-viewport') ?? section?.querySelector('.review-picture'))?.getBoundingClientRect();
  if (!section || !room || !view) return null;
  // Higher than the room, it scrolls inside.
  const size = { width: popup.offsetWidth, height: Math.min(popup.offsetHeight, room.height) };
  const { left, top } = popupPlace(box && partRect(box, view), size, room);
  const origin = section.getBoundingClientRect();
  return { left: left - origin.left, top: top - origin.top, maxHeight: room.height };
}

/** Placed before it is seen, and again when the part, the pop-up or the room changes. */
function usePlace(root: RefObject<HTMLDivElement | null>, box: NotePopupProps['box']): Placed {
  const [placed, setPlaced] = useState(START);
  useLayoutEffect(() => {
    const popup = root.current;
    if (!popup) return;
    const place = () => {
      const next = placeOf(popup, box);
      if (next) setPlaced((last) => (last.left === next.left && last.top === next.top && last.maxHeight === next.maxHeight ? last : next));
    };
    place();
    const sizes = new ResizeObserver(place);
    sizes.observe(popup);
    const room = popup.closest('section')?.querySelector('.review-room');
    if (room) sizes.observe(room);
    return () => sizes.disconnect();
  }, [root, box]);
  return placed;
}

/** A pop-up that closes with the focus in it hands it on: a key can close it from any of its buttons. */
function useFocusHandedOn(root: RefObject<HTMLDivElement | null>, onLeave: () => void) {
  const leave = useRef(onLeave);
  useEffect(() => {
    leave.current = onLeave;
  }, [onLeave]);
  useLayoutEffect(() => {
    const popup = root.current;
    return () => {
      if (!popup?.contains(document.activeElement)) return;
      // After the new page is drawn, and only when the pop-up is really gone.
      queueMicrotask(() => {
        if (!popup.isConnected) leave.current();
      });
    };
  }, [root]);
}

/** The note on what is selected, beside it, while the frame is enlarged. */
export function NotePopup({ box, onDone, ...editor }: NotePopupProps) {
  const root = useRef<HTMLDivElement>(null);
  const placed = usePlace(root, box);
  useFocusHandedOn(root, editor.onLeave);
  return (
    // Above the pins and outlines on the picture.
    <div ref={root} data-note-editor role="group" aria-label="Note" style={placed} className="absolute z-30 w-80 max-w-full space-y-2 overflow-y-auto rounded-md border border-slate-300 bg-white p-3 shadow-lg">
      <NoteEditor {...editor} />
      <div className="flex justify-end">
        <button type="button" onClick={onDone} className="rounded-md bg-slate-900 px-3 py-1 text-xs text-white hover:bg-slate-700">
          Done
        </button>
      </div>
    </div>
  );
}
