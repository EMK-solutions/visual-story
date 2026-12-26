'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { isSamePart, outerPart, partPath, type FramePart } from '@visual-flow/story-core';
import type { FramePlace, Selection, SelectionTarget } from './selection';

export interface SelectionOptions {
  place: FramePlace;
  parts: readonly FramePart[];
  /** The player rests on the frame. */
  isStill: boolean;
  /** Rests on the frame, in *One frame*. */
  openFrame: (frameId: string) => void;
  /** The author selected something: the panel shows *Notes*. */
  onSelect: () => void;
}

export interface SelectionState {
  selection: Selection;
  /** From the outermost part to the selected one; [] without a part. */
  path: readonly FramePart[];
  /** On the frame shown. Null: nothing is selected. The same target again keeps everything as it is. */
  select(target: SelectionTarget | null): void;
  /** On any frame, which is opened first. */
  selectIn(place: FramePlace, target: SelectionTarget): void;
  /** One level out; false when nothing was selected or the story plays. */
  goOut(): boolean;
}

/** What the author chose, and the frame it is on. */
interface Held {
  frameId: string;
  target: SelectionTarget | null;
}

const FRAME: SelectionTarget = { kind: 'frame' };

function isSameTarget(a: SelectionTarget | null, b: SelectionTarget | null): boolean {
  if (a === null || b === null) return a === b;
  return a.kind === 'part' && b.kind === 'part' ? isSamePart(a.part, b.part) : a.kind === b.kind;
}

/** Only the ref of a part is kept, not the part itself with its children. */
const plain = (target: SelectionTarget | null): SelectionTarget | null =>
  target?.kind === 'part' ? { kind: 'part', part: { kind: target.part.kind, id: target.part.id } } : target;

/** One level out of a target; null: nothing. */
function outerTarget(parts: readonly FramePart[], target: SelectionTarget): SelectionTarget | null {
  const outer = target.kind === 'part' ? outerPart(parts, target.part) : null;
  return outer === null ? null : { kind: 'part', part: outer };
}

/**
 * The selection of step 4: a part of the frame shown, the frame, its scene or the story. It ends when another frame is
 * shown, and stays while the story plays within one. Its functions stay the same all the time.
 */
export function useSelection(options: SelectionOptions): SelectionState {
  const { place, parts } = options;
  const { frameId, sceneId } = place;
  const [held, setHeld] = useState<Held>({ frameId, target: null });
  if (held.frameId !== frameId) setHeld({ frameId, target: null });
  const target = held.frameId === frameId ? held.target : null;

  const nowRef = useRef({ ...options, target });
  nowRef.current = { ...options, target };
  const put = useCallback((on: string, next: SelectionTarget | null) => {
    setHeld((last) => (last.frameId === on && isSameTarget(last.target, next) ? last : { frameId: on, target: plain(next) }));
  }, []);
  const hold = useCallback(
    (on: string, next: SelectionTarget | null) => {
      put(on, next);
      if (next !== null) nowRef.current.onSelect();
    },
    [put],
  );
  const select = useCallback((next: SelectionTarget | null) => hold(nowRef.current.place.frameId, next), [hold]);
  const selectIn = useCallback(
    (on: FramePlace, next: SelectionTarget) => {
      // Both in one render, so that the new frame does not end its own selection.
      nowRef.current.openFrame(on.frameId);
      hold(on.frameId, next);
    },
    [hold],
  );
  const goOut = useCallback(() => {
    const now = nowRef.current;
    if (!now.isStill || now.target === null) return false;
    // Not a choice of the author: the tab stays.
    put(now.place.frameId, outerTarget(now.parts, now.target));
    return true;
  }, [put]);

  const selection = useMemo((): Selection => ({ frameId, sceneId, target: target ?? FRAME, isChosen: target !== null }), [frameId, sceneId, target]);
  const path = useMemo(() => (target?.kind === 'part' ? partPath(parts, target.part) : []), [parts, target]);
  return useMemo(() => ({ selection, path, select, selectIn, goOut }), [selection, path, select, selectIn, goOut]);
}
