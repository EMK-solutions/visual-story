import type { Camera, Element, ElementState, Project, Snapshot } from '../types';
import { SEEN_OPACITY, type KeyFramesSheet } from './sheet';

/**
 * Two storyboards compared key frame by key frame (ADR-010 Decision 4, SB P5): is a frame the same,
 * and if not, what changed. The fixed-input check of an update (`fixedFrameFaults`) and the studio's
 * *Compare* read the same differences. Judged on assembled projects, so pictures with areas and free
 * pictures are compared alike, by their resolved boxes. Pure and deterministic.
 */

/** Place and size in design pixels. */
export const BOX_TOLERANCE = 0.5;
/** Place and size of an attached child, in fractions of its parent's box. */
export const FRACTION_TOLERANCE = 0.0005;
/** Every other number of a state (opacity, value, draw, …). */
export const STATE_TOLERANCE = 0.001;

/** One side of a comparison: an assembled storyboard (unthemed or both themed alike). */
export interface KeyFramesSide {
  project: Project;
  sheet: Pick<KeyFramesSheet, 'rows' | 'keyVisuals'>;
}

export type ChangeKind = 'same' | 'changed' | 'new' | 'gone';

export type FrameDifference =
  | { kind: 'missing' }
  | { kind: 'segments'; before: string[]; after: string[] }
  | { kind: 'camera' }
  /** Seen now, not before. */
  | { kind: 'shown'; elementId: string }
  /** Seen before, not now. */
  | { kind: 'hidden'; elementId: string }
  /** Place, size or another state field. */
  | { kind: 'state'; elementId: string }
  /** Its record: content, tone, look, … */
  | { kind: 'element'; elementId: string };

export interface FrameChange {
  frameId: string;
  change: ChangeKind;
  differences: FrameDifference[];
}

export interface KeyVisualChange {
  id: string;
  change: ChangeKind;
}

export interface KeyFramesComparison {
  frames: FrameChange[];
  keyVisuals: KeyVisualChange[];
}

/** What an update must return as it was: key frames (approved ones also in `approved`) and key visuals, by id. */
export interface FixedInput {
  frames: string[];
  approved: string[];
  keyVisuals: string[];
}

const BOX_FIELDS: ReadonlySet<string> = new Set(['x', 'y', 'width', 'height']);

/** JSON with the keys of every object sorted, so two equal records give the same text. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value)
      .filter(([, inner]) => inner !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, inner]) => `${JSON.stringify(key)}:${stableJson(inner)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'undefined';
}

/** An element's record as compared: everything but its id and `focusSnapshotId`. */
function recordText(element: Element | undefined): string | null {
  if (element === undefined) return null;
  const { id: _id, focusSnapshotId: _focus, ...record } = element;
  return stableJson(record);
}

const elementOf = (project: Project, id: string): Element | undefined => project.story.elements.find((element) => element.id === id);
const snapshotOf = (project: Project, id: string): Snapshot | undefined => project.story.snapshots.find((snapshot) => snapshot.id === id);
const isSeen = (state: ElementState | undefined): state is ElementState => state !== undefined && state.opacity > SEEN_OPACITY;

/** The same record on both sides (both missing counts as the same). */
const sameRecord = (before: Project, after: Project, id: string): boolean => recordText(elementOf(before, id)) === recordText(elementOf(after, id));

/** `1.2` per snapshot id: scene number in row order of first appearance, frame number in its scene, both from 1. */
export function frameLabels(sheet: Pick<KeyFramesSheet, 'rows'>): Map<string, string> {
  const scenes: string[] = [];
  const counts = new Map<string, number>();
  const labels = new Map<string, string>();
  for (const row of sheet.rows) {
    if (!scenes.includes(row.sceneId)) scenes.push(row.sceneId);
    const count = (counts.get(row.sceneId) ?? 0) + 1;
    counts.set(row.sceneId, count);
    labels.set(row.snapshotId, `${scenes.indexOf(row.sceneId) + 1}.${count}`);
  }
  return labels;
}

/** Two numbers within `tolerance`; anything else must be equal by stable JSON. */
function sameValue(a: unknown, b: unknown, tolerance: number): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= tolerance;
  return stableJson(a) === stableJson(b);
}

/** Decision 4: boxes within `BOX_TOLERANCE` (an attached child's within `FRACTION_TOLERANCE`), other numbers within `STATE_TOLERANCE`, a field on one side only differs. */
function sameState(before: ElementState, after: ElementState, isChild: boolean): boolean {
  const attached = isChild && before.detached !== true && after.detached !== true;
  const boxTolerance = attached ? FRACTION_TOLERANCE : BOX_TOLERANCE;
  const fields = new Set([...Object.keys(before), ...Object.keys(after)]);
  const beforeFields = before as unknown as Record<string, unknown>;
  const afterFields = after as unknown as Record<string, unknown>;
  return [...fields].every((field) => {
    const a = beforeFields[field];
    const b = afterFields[field];
    if (a === undefined || b === undefined) return a === b;
    return sameValue(a, b, BOX_FIELDS.has(field) ? boxTolerance : STATE_TOLERANCE);
  });
}

/** A still's camera; none is the whole frame. */
function cameraOf(project: Project, snapshot: Snapshot): Camera {
  return snapshot.camera ?? { x: 0, y: 0, width: project.frame.designWidth, height: project.frame.designHeight };
}

function sameCamera(a: Camera, b: Camera): boolean {
  return (['x', 'y', 'width', 'height'] as const).every((field) => Math.abs(a[field] - b[field]) <= BOX_TOLERANCE);
}

const sameList = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((id, index) => id === b[index]);

/** The differences of one element in one frame, in the order shown, hidden, state, element. */
function elementDifferences(before: KeyFramesSide, after: KeyFramesSide, beforeStill: Snapshot, afterStill: Snapshot, elementId: string): FrameDifference[] {
  const was = beforeStill.states[elementId];
  const is = afterStill.states[elementId];
  if (!isSeen(was) && !isSeen(is)) return [];
  if (!isSeen(was)) return [{ kind: 'shown', elementId }];
  if (!isSeen(is)) return [{ kind: 'hidden', elementId }];
  const differences: FrameDifference[] = [];
  const isChild = elementOf(before.project, elementId)?.parentId !== undefined;
  if (!sameState(was, is, isChild)) differences.push({ kind: 'state', elementId });
  if (!sameRecord(before.project, after.project, elementId)) differences.push({ kind: 'element', elementId });
  return differences;
}

/** [] when the frame is the same (Decision 4); `[{ kind: 'missing' }]` when `after` has no row for it. Order: segments, camera, then per element id (sorted) shown, hidden, state, element. */
export function frameDifferences(before: KeyFramesSide, after: KeyFramesSide, frameId: string): FrameDifference[] {
  const beforeRow = before.sheet.rows.find((row) => row.snapshotId === frameId);
  const afterRow = after.sheet.rows.find((row) => row.snapshotId === frameId);
  const beforeStill = snapshotOf(before.project, frameId);
  const afterStill = snapshotOf(after.project, frameId);
  if (afterRow === undefined || afterStill === undefined) return [{ kind: 'missing' }];
  const differences: FrameDifference[] = [];
  const beforeSegments = beforeRow?.segmentIds ?? [];
  if (!sameList(beforeSegments, afterRow.segmentIds)) differences.push({ kind: 'segments', before: [...beforeSegments], after: [...afterRow.segmentIds] });
  if (beforeStill === undefined) return [...differences, { kind: 'camera' }];
  if (!sameCamera(cameraOf(before.project, beforeStill), cameraOf(after.project, afterStill))) differences.push({ kind: 'camera' });
  const ids = [...new Set([...Object.keys(beforeStill.states), ...Object.keys(afterStill.states)])].sort();
  for (const id of ids) differences.push(...elementDifferences(before, after, beforeStill, afterStill, id));
  return differences;
}

/** A key visual is the same when `after` has it with the same name, role and element, and that element's record is equal. */
function keyVisualChange(before: KeyFramesSide, after: KeyFramesSide, id: string): ChangeKind {
  const was = before.sheet.keyVisuals.find((visual) => visual.id === id);
  const is = after.sheet.keyVisuals.find((visual) => visual.id === id);
  if (was === undefined) return is === undefined ? 'gone' : 'new';
  if (is === undefined) return 'gone';
  const sameEntry = was.name === is.name && was.role === is.role && was.elementId === is.elementId;
  return sameEntry && sameRecord(before.project, after.project, was.elementId) ? 'same' : 'changed';
}

/** Frames: `after`'s rows in order (same, changed or new), then `before`'s rows that are gone, in their order. Key visuals: `after`'s in order (same, changed, new), then gone ones. */
export function compareKeyFrames(before: KeyFramesSide, after: KeyFramesSide): KeyFramesComparison {
  const beforeFrames = new Set(before.sheet.rows.map((row) => row.snapshotId));
  const afterFrames = new Set(after.sheet.rows.map((row) => row.snapshotId));
  const kept: FrameChange[] = after.sheet.rows.map(({ snapshotId }) => {
    if (!beforeFrames.has(snapshotId)) return { frameId: snapshotId, change: 'new', differences: [] };
    const differences = frameDifferences(before, after, snapshotId);
    return { frameId: snapshotId, change: differences.length === 0 ? 'same' : 'changed', differences };
  });
  const gone: FrameChange[] = before.sheet.rows
    .filter((row) => !afterFrames.has(row.snapshotId))
    .map((row) => ({ frameId: row.snapshotId, change: 'gone', differences: [{ kind: 'missing' }] }));
  const beforeVisuals = new Set(before.sheet.keyVisuals.map((visual) => visual.id));
  const afterVisuals = new Set(after.sheet.keyVisuals.map((visual) => visual.id));
  const keyVisuals: KeyVisualChange[] = [
    ...after.sheet.keyVisuals.map((visual) => ({ id: visual.id, change: beforeVisuals.has(visual.id) ? keyVisualChange(before, after, visual.id) : ('new' as const) })),
    ...before.sheet.keyVisuals.filter((visual) => !afterVisuals.has(visual.id)).map((visual) => ({ id: visual.id, change: 'gone' as const })),
  ];
  return { frames: [...kept, ...gone], keyVisuals };
}

/** One difference of a fixed frame in words for the model. */
function differencePart(difference: FrameDifference): string {
  switch (difference.kind) {
    case 'missing':
      return 'it is missing';
    case 'segments':
      return `it covers ${difference.after.join(', ')} instead of ${difference.before.join(', ')}`;
    case 'camera':
      return 'its camera moved';
    case 'shown':
      return `"${difference.elementId}" is new in it`;
    case 'hidden':
      return `"${difference.elementId}" is no longer in it`;
    case 'state':
      return `"${difference.elementId}" has another place or size`;
    case 'element':
      return `"${difference.elementId}" looks different (an element looks the same in every key frame: change its look only when it is in no fixed key frame)`;
  }
}

function fixedFrameFault(before: KeyFramesSide, after: KeyFramesSide, fixed: FixedInput, frameId: string, labels: ReadonlyMap<string, string>): string | null {
  const differences = frameDifferences(before, after, frameId);
  if (differences.length === 0) return null;
  const why = fixed.approved.includes(frameId) ? 'approved' : 'no note is about it';
  const head = `Key frame "${frameId}" (${labels.get(frameId) ?? '?'}) is fixed (${why})`;
  if (differences.some((difference) => difference.kind === 'missing')) return `${head} but is missing. Return it exactly as it was.`;
  return `${head} but changed: ${differences.map(differencePart).join('; ')}. Return it exactly as it was.`;
}

function fixedKeyVisualFault(before: KeyFramesSide, after: KeyFramesSide, id: string): string | null {
  const was = before.sheet.keyVisuals.find((visual) => visual.id === id);
  const is = after.sheet.keyVisuals.find((visual) => visual.id === id);
  if (was === undefined) return null;
  if (is === undefined) return `Key visual "${id}" is fixed (no note names it) but is missing. Keep it in "keyVisuals" with the same element.`;
  if (was.name !== is.name || was.role !== is.role || was.elementId !== is.elementId) {
    return `Key visual "${id}" is fixed (no note names it) but changed: its name, role or element changed. Return it as it was.`;
  }
  if (sameRecord(before.project, after.project, was.elementId)) return null;
  return `Key visual "${id}" is fixed (no note names it) but changed: its element "${was.elementId}" looks different. Return it as it was.`;
}

/** The faults of an answer that changed fixed input, in words for the model; [] when it kept it. */
export function fixedFrameFaults(before: KeyFramesSide, after: KeyFramesSide, fixed: FixedInput): string[] {
  const labels = frameLabels(before.sheet);
  const frames = fixed.frames.map((id) => fixedFrameFault(before, after, fixed, id, labels));
  const visuals = fixed.keyVisuals.map((id) => fixedKeyVisualFault(before, after, id));
  return [...frames, ...visuals].filter((fault): fault is string => fault !== null);
}
