import { assembleKeyFrames, frameParts, KEY_FRAMES_BLOCKS_FIXTURE, partPath, type FramePart, type FramePartRef, type Project } from '@visual-flow/story-core';
import { sheetOfVersion } from '../storyboard-view';

/** Frames with nested parts: in `k2` the area *Rail* holds the cards *The brief step*, *Call* and *Offer*, each with a number and a label. */

const { answer, segments } = KEY_FRAMES_BLOCKS_FIXTURE;
export const STEPS_ANSWER = JSON.stringify(answer);
export const STEPS_PROJECT = assembleKeyFrames(answer, segments, 'steps').project as Project;
export const STEPS_SHEET = sheetOfVersion(STEPS_PROJECT, STEPS_ANSWER);

export const stepsParts = (frameId: 'k1' | 'k2' | 'k3'): FramePart[] => frameParts({ project: STEPS_PROJECT, sheet: STEPS_SHEET }, frameId);

export const areaRef = (id: string): FramePartRef => ({ kind: 'area', id });
export const elementRef = (id: string): FramePartRef => ({ kind: 'element', id });

export function partOf(parts: readonly FramePart[], ref: FramePartRef): FramePart {
  const part = partPath(parts, ref).at(-1);
  if (!part) throw new Error(`No part ${ref.kind} ${ref.id}`);
  return part;
}
