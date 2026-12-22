'use client';

import { useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref, type RefObject } from 'react';
import { clickedPart, isSamePart, type FramePart, type FramePartRef } from '@visual-flow/story-core';
import { PartBox } from './PartBox';
import { flatParts, partKey, siblingPart } from './selection';
import { shortcutKey } from './shortcut-key';

export interface SelectionLayerProps {
  frameId: string;
  /** '1.2'. */
  label: string;
  parts: readonly FramePart[];
  selected: FramePartRef | null;
  /** Null: a place outside every part. */
  onSelect: (part: FramePartRef | null) => void;
  /** N on a part, which is selected first; elsewhere the page has that key. */
  onWriteNote: () => void;
  ref?: Ref<HTMLDivElement>;
  /** Drawn over the parts. */
  children?: ReactNode;
}

type Point = { x: number; y: number };

const HELP = 'Enter selects a part, and goes into a selected one. Up and down: the parts beside it. Escape: one level out. N: write the note.';
/** Keys of the player that change the frame. */
const FRAME_KEYS: readonly string[] = ['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'];

/** The pointer as a share of the layer; null while the layer has no size. */
function pointOf(event: MouseEvent<HTMLElement>): Point | null {
  const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
  return width > 0 && height > 0 ? { x: (event.clientX - left) / width, y: (event.clientY - top) / height } : null;
}

/** The part the next click reaches, also after the selection or the frame changed under a pointer at rest. */
function useHoveredPart(parts: readonly FramePart[], selected: FramePartRef | null) {
  const [hovered, setHovered] = useState<FramePartRef | null>(null);
  const point = useRef<Point | null>(null);
  const hoverAt = (at: Point | null) => {
    point.current = at;
    const next = at && clickedPart(parts, at, selected);
    setHovered((last) => (isSamePart(last, next) ? last : next));
  };
  const hoverRef = useRef(hoverAt);
  hoverRef.current = hoverAt;
  useEffect(() => hoverRef.current(point.current), [parts, selected]);
  return { hovered, hoverAt };
}

const focusedPart = (root: HTMLElement | null): boolean =>
  document.activeElement instanceof HTMLElement && document.activeElement.dataset.part !== undefined && root?.contains(document.activeElement) === true;

const focusTabStop = (root: HTMLElement | null): void => root?.querySelector<HTMLElement>('[data-part][tabindex="0"]')?.focus({ preventScroll: true });

/** Moves the focus with the selection, and into the new frame, but only when it was on a part. Returns what a frame key and a blur report. */
function useFollowingFocus(root: RefObject<HTMLDivElement | null>, frameId: string, selected: FramePartRef | null) {
  /** A key that changes the frame was pressed on a part. The part may be gone when the new frame is drawn. */
  const isLeaving = useRef(false);
  const selectedKey = selected && partKey(selected);
  useLayoutEffect(() => {
    if (selectedKey !== null && focusedPart(root.current)) focusTabStop(root.current);
  }, [root, selectedKey]);
  useLayoutEffect(() => {
    if (isLeaving.current) focusTabStop(root.current);
    isLeaving.current = false;
  }, [root, frameId]);
  return (leaving: boolean) => {
    isLeaving.current = leaving;
  };
}

interface LayerKeys extends Pick<SelectionLayerProps, 'parts' | 'selected' | 'onSelect' | 'onWriteNote'> {
  all: readonly FramePart[];
  setLeaving: (leaving: boolean) => void;
}

/** The keys on a part that has the focus; what it leaves is the page's. */
function handleLayerKey(event: KeyboardEvent<HTMLDivElement>, { parts, all, selected, onSelect, onWriteNote, setLeaving }: LayerKeys): void {
  const key = event.target instanceof HTMLElement ? event.target.dataset.part : undefined;
  const part = all.find((one) => partKey(one) === key);
  if (!part || event.ctrlKey || event.altKey || event.metaKey) return;
  if (FRAME_KEYS.includes(event.key)) return setLeaving(!event.shiftKey);
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    const beside = siblingPart(parts, part, event.key === 'ArrowDown' ? 1 : -1);
    if (beside) onSelect(beside);
  } else if (shortcutKey(event) === 'n') {
    if (!isSamePart(part, selected)) onSelect(part);
    onWriteNote();
  }
  // Held down, Enter would run through the levels.
  else if (event.key !== 'Enter' || !event.repeat) return;
  event.preventDefault();
}

/** Lies exactly over the picture of a still frame: selects its parts by pointer and by keyboard. */
export function SelectionLayer({ frameId, label, parts, selected, onSelect, onWriteNote, ref, children }: SelectionLayerProps) {
  const helpId = useId();
  const root = useRef<HTMLDivElement>(null);
  useImperativeHandle<HTMLDivElement | null, HTMLDivElement | null>(ref, () => root.current, []);
  const [focused, setFocused] = useState<FramePartRef | null>(null);
  const { hovered, hoverAt } = useHoveredPart(parts, selected);
  const setLeaving = useFollowingFocus(root, frameId, selected);
  const all = useMemo(() => flatParts(parts), [parts]);
  const tabStop = all.find((part) => isSamePart(part, selected)) ?? all.find((part) => isSamePart(part, focused)) ?? all[0] ?? null;

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const point = pointOf(event);
    if (point) onSelect(clickedPart(parts, point, selected));
  };
  const onPress = (part: FramePart) => {
    const next = isSamePart(part, selected) ? part.children[0] : part;
    if (next) onSelect(next);
  };

  return (
    <div
      ref={root}
      role="group"
      aria-label={`Parts of frame ${label}`}
      aria-describedby={helpId}
      onMouseMove={(event) => hoverAt(pointOf(event))}
      onMouseLeave={() => hoverAt(null)}
      onClick={onClick}
      onKeyDown={(event) => handleLayerKey(event, { parts, all, selected, onSelect, onWriteNote, setLeaving })}
      onBlur={() => setLeaving(false)}
      className={`absolute inset-0 ${hovered ? 'cursor-pointer' : ''}`}
    >
      <span id={helpId} className="sr-only">
        {HELP}
      </span>
      {all.map((part) => (
        <PartBox key={partKey(part)} part={part} isSelected={isSamePart(part, selected)} isHovered={isSamePart(part, hovered)} isTabStop={part === tabStop} onPress={onPress} onFocus={setFocused} />
      ))}
      {children}
    </div>
  );
}
