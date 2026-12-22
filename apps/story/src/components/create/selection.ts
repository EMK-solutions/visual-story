import { outerPart, isSamePart, type FramePart, type FramePartRef } from '@visual-flow/story-core';

/** What is selected on the frame shown. Pure; knows nothing of notes. */

export interface FramePlace {
  frameId: string;
  sceneId: string;
}

/** What is selected. 'story' only for an opened note that was written on no frame. */
export type SelectionTarget = { kind: 'frame' } | { kind: 'part'; part: FramePartRef } | { kind: 'scene' } | { kind: 'story' };

export interface Selection extends FramePlace {
  target: SelectionTarget;
  /** The author chose it. False for the frame when nothing is selected. */
  isChosen: boolean;
}

/** One string per part of a frame. */
export const partKey = ({ kind, id }: FramePartRef): string => `${kind}:${id}`;

/** Frame and target as one string; `isChosen` is not in it. */
export function selectionKey({ frameId, target }: Selection): string {
  return JSON.stringify([frameId, target.kind, target.kind === 'part' ? partKey(target.part) : null]);
}

/** All parts, in tree order. */
export function flatParts(parts: readonly FramePart[]): FramePart[] {
  return parts.flatMap((part) => [part, ...flatParts(part.children)]);
}

/** The next or previous part of the same level; null at its ends. */
export function siblingPart(parts: readonly FramePart[], ref: FramePartRef, by: 1 | -1): FramePart | null {
  const level = outerPart(parts, ref)?.children ?? parts;
  const index = level.findIndex((part) => isSamePart(part, ref));
  return index < 0 ? null : (level[index + by] ?? null);
}
