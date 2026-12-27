'use client';

import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { FramePart } from '@visual-flow/story-core';
import { NoteEditor, type NoteEditorProps } from './NoteEditor';
import { popupPlace } from './popup-place';
import { usePopupPlace } from './use-popup-place';

export interface NotePopupProps extends NoteEditorProps {
  /** The selected part, in shares of what the animation shows in; null: the frame, its scene or the story. */
  box: FramePart['box'] | null;
  onDone: () => void;
  /** Above the note: the tools of a selected text. */
  tools?: ReactNode;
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
export function NotePopup({ box, onDone, tools, ...editor }: NotePopupProps) {
  const root = useRef<HTMLDivElement>(null);
  const placed = usePopupPlace(root, box, popupPlace);
  useFocusHandedOn(root, editor.onLeave);
  return (
    // Above the pins and outlines on the picture.
    <div ref={root} data-note-editor role="group" aria-label="Note" style={placed} className="absolute z-30 w-80 max-w-full space-y-2 overflow-y-auto rounded-md border border-slate-300 bg-white p-3 shadow-lg">
      {tools && <div className="border-b border-slate-200 pb-2">{tools}</div>}
      <NoteEditor {...editor} />
      <div className="flex justify-end">
        <button type="button" onClick={onDone} className="rounded-md bg-slate-900 px-3 py-1 text-xs text-white hover:bg-slate-700">
          Done
        </button>
      </div>
    </div>
  );
}
