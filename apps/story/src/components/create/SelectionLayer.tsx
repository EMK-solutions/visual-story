'use client';

import { useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref, type RefObject } from 'react';
import { clickedPart, isSamePart, type FramePart, type FramePartRef } from '@visual-flow/story-core';
import { PartBox } from './PartBox';
import { isOnAnimation, placeStyle, type PicturePlace } from './picture-place';
import { flatParts, partKey, siblingPart } from './selection';
import { shortcutKey } from './shortcut-key';
import { nearestTo, type TextRow } from './text-editing';
import type { TextEditing } from './use-text-editing';

export interface SelectionLayerProps {
  frameId: string;
  /** '1.2'. */
  label: string;
  parts: readonly FramePart[];
  /** Where the animation and the speaker are on the picture; the same object while the frame stays. */
  place: PicturePlace;
  selected: FramePartRef | null;
  /** Null: a place outside every part, the speaker's too. */
  onSelect: (part: FramePartRef | null) => void;
  /** N on a part, which is selected first; elsewhere the page has that key. */
  onWriteNote: () => void;
  /** Texts of the frame can be changed by hand; absent: they cannot. */
  texts?: LayerTexts;
  ref?: Ref<HTMLDivElement>;
  /** Drawn over the parts. */
  children?: ReactNode;
}

type Point = { x: number; y: number };

/** What the keys and a double click do to a text. */
export interface LayerTexts extends Pick<TextEditing, 'rowsOf' | 'row' | 'pickRow'> {
  /** Starts typing in a part, in the words at a point when there are several; false when it holds none. */
  edit: (part: FramePart, at?: Point) => boolean;
  /** A click selects the text under it at once, not first the card around it. */
  isFirst: boolean;
  /** The text under a point; null: none. */
  at: (point: Point) => FramePart | null;
  /** Moves the part, when it is the selected text; false when it cannot. */
  nudge: (part: FramePart, by: Point) => boolean;
}

const HELP = 'Enter selects a part, and goes into a selected one. Up and down: the parts beside it. Escape: one level out. N: write the note.';
const TEXT_HELP = ' On a selected text, Enter or F2 opens its words, and Alt with an arrow key moves it.';
/** Shares of the view a key moves a text, and with Shift. */
const NUDGE = 0.01;
const FINE_NUDGE = 0.002;
const ARROWS: Readonly<Record<string, Point>> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };
/** Keys of the player that change the frame. */
const FRAME_KEYS: readonly string[] = ['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'];

/** The pointer as a share of the animation's box, also outside it; null while the box has no size. */
function pointIn(box: HTMLElement | null, event: MouseEvent): Point | null {
  if (!box) return null;
  const { left, top, width, height } = box.getBoundingClientRect();
  return width > 0 && height > 0 ? { x: (event.clientX - left) / width, y: (event.clientY - top) / height } : null;
}

/** The part a click reaches. On the speaker and beside the animation there is none. */
const partAt = ({ parts, place, selected, texts }: Pick<SelectionLayerProps, 'parts' | 'place' | 'selected' | 'texts'>, point: Point): FramePart | null =>
  isOnAnimation(place, point) ? ((texts?.isFirst ? texts.at(point) : null) ?? clickedPart(parts, point, selected)) : null;

/** What the pointer is on: a part, and of a number with a label the one of the two. */
interface Hovered {
  part: FramePartRef;
  row: TextRow | null;
}

/** The part the next click reaches, also after the selection or the frame changed under a pointer at rest. */
function useHoveredPart({ parts, place, selected, texts }: Pick<SelectionLayerProps, 'parts' | 'place' | 'selected' | 'texts'>) {
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const point = useRef<Point | null>(null);
  const hoverAt = (at: Point | null) => {
    point.current = at;
    const part = at && partAt({ parts, place, selected, texts }, at);
    const next = at && part && { part, row: rowAt(texts, part, at) };
    setHovered((last) => (isSamePart(last?.part ?? null, part) && last?.row?.part === next?.row?.part ? last : next));
  };
  const hoverRef = useRef(hoverAt);
  hoverRef.current = hoverAt;
  useEffect(() => hoverRef.current(point.current), [parts, place, selected, texts]);
  return { hovered, hoverAt };
}

/** Of a number with a label the one under a point; null for any other part. */
const rowAt = (texts: LayerTexts | undefined, part: FramePartRef, { y }: Point): TextRow | null => (texts && nearestTo(texts.rowsOf(part), y)) ?? null;

/** A part as it is marked: of a number with a label only the one of the two that is selected or under the pointer. */
function markedPart(part: FramePart, isSelected: boolean, hovered: Hovered | null, texts: LayerTexts | undefined): FramePart {
  const row = isSelected ? texts?.rowsOf(part).find((one) => one.part === texts.row) : isSamePart(part, hovered?.part ?? null) ? hovered?.row : null;
  return row ? { ...part, name: row.name, box: row.box } : part;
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

/** F2 and Alt with an arrow key on a part; true when it was one of them. */
function handleTextKey(event: KeyboardEvent, part: FramePart, texts: LayerTexts): boolean {
  if (event.ctrlKey || event.metaKey) return false;
  if (event.key === 'F2' && !event.altKey) return texts.edit(part);
  const way = event.altKey ? ARROWS[event.key] : undefined;
  const by = event.shiftKey ? FINE_NUDGE : NUDGE;
  return way !== undefined && texts.nudge(part, { x: way.x * by, y: way.y * by });
}

/** The other text of a selected number with a label, above or below the selected one. */
function besideRow(texts: LayerTexts | undefined, part: FramePart, by: 1 | -1): TextRow | null {
  const rows = texts?.rowsOf(part) ?? [];
  const at = rows.findIndex((row) => row.part === texts?.row);
  return at < 0 ? null : (rows[at + by] ?? null);
}

interface LayerKeys extends Pick<SelectionLayerProps, 'parts' | 'selected' | 'onSelect' | 'onWriteNote' | 'texts'> {
  all: readonly FramePart[];
  setLeaving: (leaving: boolean) => void;
}

/** The keys on a part that has the focus; what it leaves is the page's. */
function handleLayerKey(event: KeyboardEvent<HTMLDivElement>, { parts, all, selected, onSelect, onWriteNote, texts, setLeaving }: LayerKeys): void {
  const key = event.target instanceof HTMLElement ? event.target.dataset.part : undefined;
  const part = all.find((one) => partKey(one) === key);
  // Alt+Left is *Back* in the browser: not on a text that it moves.
  if (part && texts && handleTextKey(event, part, texts)) return event.preventDefault();
  if (!part || event.ctrlKey || event.altKey || event.metaKey) return;
  if (FRAME_KEYS.includes(event.key)) return setLeaving(!event.shiftKey);
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    const by = event.key === 'ArrowDown' ? 1 : -1;
    const row = isSamePart(part, selected) ? besideRow(texts, part, by) : null;
    const beside = siblingPart(parts, part, by);
    if (row) texts?.pickRow(part, row.part);
    else if (beside) onSelect(beside);
  } else if (shortcutKey(event) === 'n') {
    if (!isSamePart(part, selected)) onSelect(part);
    onWriteNote();
  }
  // Held down, Enter would run through the levels.
  else if (event.key !== 'Enter' || !event.repeat) return;
  event.preventDefault();
}

/** Lies exactly over the picture of a still frame: selects its parts by pointer and by keyboard. The parts stand where the animation shows. */
export function SelectionLayer({ frameId, label, parts, place, selected, onSelect, onWriteNote, texts, ref, children }: SelectionLayerProps) {
  const helpId = useId();
  const root = useRef<HTMLDivElement>(null);
  const animation = useRef<HTMLDivElement>(null);
  useImperativeHandle<HTMLDivElement | null, HTMLDivElement | null>(ref, () => root.current, []);
  const [focused, setFocused] = useState<FramePartRef | null>(null);
  const { hovered, hoverAt } = useHoveredPart({ parts, place, selected, texts });
  const setLeaving = useFollowingFocus(root, frameId, selected);
  const all = useMemo(() => flatParts(parts), [parts]);
  const tabStop = all.find((part) => isSamePart(part, selected)) ?? all.find((part) => isSamePart(part, focused)) ?? all[0] ?? null;

  // The other text of the selected number and label, under the pointer.
  const otherRow = hovered && isSamePart(hovered.part, selected) && hovered.row?.part !== texts?.row ? hovered.row : null;

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const point = pointIn(animation.current, event);
    if (!point) return;
    const part = partAt({ parts, place, selected, texts }, point);
    const row = part && rowAt(texts, part, point);
    if (part && row) texts?.pickRow(part, row.part);
    onSelect(part);
  };
  const onDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
    const point = pointIn(animation.current, event);
    const text = point && isOnAnimation(place, point) ? texts?.at(point) : null;
    if (text && point) texts?.edit(text, point);
  };
  const onPress = (part: FramePart) => {
    const next = isSamePart(part, selected) ? part.children[0] : part;
    if (next) onSelect(next);
    else texts?.edit(part);
  };

  return (
    <div
      ref={root}
      role="group"
      aria-label={`Parts of frame ${label}`}
      aria-describedby={helpId}
      onMouseMove={(event) => hoverAt(pointIn(animation.current, event))}
      onMouseLeave={() => hoverAt(null)}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onKeyDown={(event) => handleLayerKey(event, { parts, all, selected, onSelect, onWriteNote, texts, setLeaving })}
      onBlur={() => setLeaving(false)}
      className={`absolute inset-0 ${hovered ? 'cursor-pointer' : ''}`}
    >
      <span id={helpId} className="sr-only">
        {texts ? HELP + TEXT_HELP : HELP}
      </span>
      {/* It cuts nothing off: a name tag may reach over the speaker. */}
      <div ref={animation} data-testid="parts-view" className="review-viewport absolute" style={placeStyle(place.viewport)}>
        {all.map((part) => {
          const isSelected = isSamePart(part, selected);
          return <PartBox key={partKey(part)} part={part} shown={markedPart(part, isSelected, hovered, texts)} isSelected={isSelected} isHovered={isSamePart(part, hovered?.part ?? null)} isTabStop={part === tabStop} onPress={onPress} onFocus={setFocused} />;
        })}
        {otherRow && <div aria-hidden data-testid="other-row" className="pointer-events-none absolute z-10 border-2 border-dashed border-teal-400" style={placeStyle(otherRow.box)} />}
        {children}
      </div>
    </div>
  );
}
