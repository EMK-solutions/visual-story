'use client';

import { useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import type { TextBox } from '@visual-flow/story-core';
import { placeStyle } from './picture-place';
import { snappedDrag, type DragKind, type SnapLines, type Snapped } from './text-snap';

export interface TextBoxHandlesProps {
  /** The text, in shares of the view. */
  box: TextBox;
  /** Its height is its own: a running text. */
  hasBottom: boolean;
  /** A number with its label, which move together: the box of both is marked. */
  isPair?: boolean;
  /** What it rests on when it comes near. */
  lines: SnapLines;
  /** It stays in here; null: anywhere. */
  room: TextBox | null;
  onBox: (box: TextBox) => void;
}

/** Nearer than this, a box goes to a line. */
const SNAP_PX = 7;
/** A press that moves less is a click. */
const CLICK_PX = 3;

const HANDLES = [
  { kind: 'left', name: 'Drag to change the width', place: 'top-1/2 -left-1.5 h-6 w-3 -translate-y-1/2 cursor-ew-resize' },
  { kind: 'right', name: 'Drag to change the width', place: 'top-1/2 -right-1.5 h-6 w-3 -translate-y-1/2 cursor-ew-resize' },
  { kind: 'bottom', name: 'Drag to change the height', place: '-bottom-1.5 left-1/2 h-3 w-6 -translate-x-1/2 cursor-ns-resize' },
] as const;

interface Drag {
  kind: DragKind;
  from: { x: number; y: number };
  isMoving: boolean;
}

/** A drag that starts on the box or a handle; the text goes there when it is let go. */
function useBoxDrag({ box, lines, room, onBox }: TextBoxHandlesProps) {
  const drag = useRef<Drag | null>(null);
  /** The click that follows a drag selects nothing. */
  const wasDragged = useRef(false);
  const [shown, setShown] = useState<Snapped | null>(null);
  const at = (event: PointerEvent<HTMLElement>, { kind, from }: Drag): Snapped | null => {
    const view = event.currentTarget.closest('.review-viewport')?.getBoundingClientRect();
    if (!view || view.width === 0 || view.height === 0) return null;
    const by = { x: (event.clientX - from.x) / view.width, y: (event.clientY - from.y) / view.height };
    // Alt: exactly where it is let go.
    const reach = event.altKey ? { x: 0, y: 0 } : { x: SNAP_PX / view.width, y: SNAP_PX / view.height };
    return snappedDrag(box, kind, by, lines, reach, room);
  };
  const start = (kind: DragKind) => (event: PointerEvent<HTMLElement>) => {
    wasDragged.current = false;
    if (event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { kind, from: { x: event.clientX, y: event.clientY }, isMoving: false };
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const now = drag.current;
    if (!now) return;
    if (!now.isMoving && Math.hypot(event.clientX - now.from.x, event.clientY - now.from.y) < CLICK_PX) return;
    now.isMoving = true;
    setShown(at(event, now));
  };
  const end = (event: PointerEvent<HTMLElement>) => {
    const now = drag.current;
    drag.current = null;
    setShown(null);
    if (!now?.isMoving) return;
    wasDragged.current = true;
    const to = at(event, now);
    if (to) onBox(to.box);
  };
  const cancel = () => {
    drag.current = null;
    setShown(null);
  };
  const onClickCapture = (event: MouseEvent) => {
    if (wasDragged.current) event.stopPropagation();
    wasDragged.current = false;
  };
  const partProps = (kind: DragKind) => ({ onPointerDown: start(kind), onPointerMove: move, onPointerUp: end, onPointerCancel: cancel });
  return { shown, partProps, onClickCapture };
}

/** The selected text on the picture: dragged it moves, by its sides it gets wider. By keyboard: Alt and the arrow keys. */
export function TextBoxHandles(props: TextBoxHandlesProps) {
  const { box, hasBottom, isPair = false } = props;
  const { shown, partProps, onClickCapture } = useBoxDrag(props);
  return (
    <>
      {shown && shown.lines.x !== null && <div aria-hidden className="pointer-events-none absolute inset-y-0 z-20 w-px bg-fuchsia-500" style={{ left: `${shown.lines.x * 100}%` }} />}
      {shown && shown.lines.y !== null && <div aria-hidden className="pointer-events-none absolute inset-x-0 z-20 h-px bg-fuchsia-500" style={{ top: `${shown.lines.y * 100}%` }} />}
      <div data-testid="text-box" onClickCapture={onClickCapture} style={placeStyle(shown?.box ?? box)} className={`absolute z-10 ${shown ? 'border-2 border-dashed border-fuchsia-500' : isPair ? 'outline-1 outline-dotted outline-teal-400/70' : ''}`}>
        <div {...partProps('move')} title="Drag to move" className="absolute inset-0 cursor-move touch-none" />
        {HANDLES.filter(({ kind }) => kind !== 'bottom' || hasBottom).map(({ kind, name, place }) => (
          <div key={kind} {...partProps(kind)} data-handle={kind} title={name} className={`absolute touch-none rounded-full border border-slate-900 bg-teal-300 ${place}`} />
        ))}
      </div>
    </>
  );
}
