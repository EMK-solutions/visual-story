import { TONE_ROLES, type Camera, type Element, type ElementState, type Project, type Snapshot, type ToneRole } from '../types';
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
  /** The elements seen in it lie on one another in another order (their order in `story.elements` breaks ties of depth). */
  | { kind: 'order' }
  /** Place, size or another state field. */
  | { kind: 'state'; elementId: string }
  /** Its record: content, tone, look, …, the drawing of a `custom:` icon it uses, and with `palette` the colours of its tones. */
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

/**
 * What else counts as part of an element's look. The drawing of a `custom:` icon it uses (`project.assets.icons`) always
 * does: one drawing is shared by every key frame.
 */
export interface CompareOptions {
  /** The palette is the model's (theme "Let the model choose"): the colours (`project.theme.palette`) of the tones an element uses count as part of it. Omitted: false. */
  palette?: boolean;
}

const CUSTOM_ICON = /^custom:(.+)$/;
const isToneRole = (value: unknown): value is ToneRole => typeof value === 'string' && (TONE_ROLES as readonly string[]).includes(value);

/** Every `[key, value]` of a value, at any depth, in written order. */
function entriesDeep(value: unknown, found: Array<[string, unknown]> = []): Array<[string, unknown]> {
  if (Array.isArray(value)) value.forEach((inner) => entriesDeep(inner, found));
  else if (typeof value === 'object' && value !== null) {
    for (const [key, inner] of Object.entries(value)) {
      found.push([key, inner]);
      entriesDeep(inner, found);
    }
  }
  return found;
}

/** The `custom:` icons a record names and the tone roles it uses, sorted, each once. */
function usesOf(record: unknown): { icons: string[]; tones: ToneRole[] } {
  const entries = entriesDeep(record);
  const icons = entries.map(([, value]) => (typeof value === 'string' ? CUSTOM_ICON.exec(value)?.[1] : undefined)).filter((name): name is string => name !== undefined);
  const tones = entries.filter(([key, value]) => key === 'tone' && isToneRole(value)).map(([, value]) => value as ToneRole);
  return { icons: [...new Set(icons)].sort(), tones: [...new Set(tones)].sort() };
}

/** An element's record as compared: everything but its id and `focusSnapshotId`, with the drawings of its own icons and, with `palette`, its tones' colours. */
function recordText(project: Project, element: Element | undefined, options: CompareOptions): string | null {
  if (element === undefined) return null;
  const { id: _id, focusSnapshotId: _focus, ...record } = element;
  const uses = usesOf(record);
  const icons = Object.fromEntries(uses.icons.map((name) => [name, project.assets?.icons?.[name] ?? null]));
  const palette = options.palette === true ? Object.fromEntries(uses.tones.map((tone) => [tone, project.theme?.palette[tone] ?? null])) : {};
  return stableJson({ record, icons, palette });
}

const elementOf = (project: Project, id: string): Element | undefined => project.story.elements.find((element) => element.id === id);
const snapshotOf = (project: Project, id: string): Snapshot | undefined => project.story.snapshots.find((snapshot) => snapshot.id === id);
const isSeen = (state: ElementState | undefined): state is ElementState => state !== undefined && state.opacity > SEEN_OPACITY;

/** The same record on both sides (both missing counts as the same). */
const sameRecord = (before: Project, after: Project, id: string, options: CompareOptions): boolean =>
  recordText(before, elementOf(before, id), options) === recordText(after, elementOf(after, id), options);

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
function elementDifferences(before: KeyFramesSide, after: KeyFramesSide, stills: { was: Snapshot; is: Snapshot }, elementId: string, options: CompareOptions): FrameDifference[] {
  const { was: beforeStill, is: afterStill } = stills;
  const was = beforeStill.states[elementId];
  const is = afterStill.states[elementId];
  if (!isSeen(was) && !isSeen(is)) return [];
  if (!isSeen(was)) return [{ kind: 'shown', elementId }];
  if (!isSeen(is)) return [{ kind: 'hidden', elementId }];
  const differences: FrameDifference[] = [];
  const isChild = elementOf(before.project, elementId)?.parentId !== undefined;
  if (!sameState(was, is, isChild)) differences.push({ kind: 'state', elementId });
  if (!sameRecord(before.project, after.project, elementId, options)) differences.push({ kind: 'element', elementId });
  return differences;
}

/** The elements seen in both stills, in the order of `story.elements` of one side. */
const seenInOrder = (project: Project, stills: { was: Snapshot; is: Snapshot }): string[] =>
  project.story.elements.map((element) => element.id).filter((id) => isSeen(stills.was.states[id]) && isSeen(stills.is.states[id]));

/** The elements seen on both sides lie on one another in the same order: their order in `story.elements` breaks ties of depth on the stage. */
const sameOrder = (before: Project, after: Project, stills: { was: Snapshot; is: Snapshot }): boolean => sameList(seenInOrder(before, stills), seenInOrder(after, stills));

/** [] when the frame is the same (Decision 4); `[{ kind: 'missing' }]` when `after` has no row for it. Order: segments, camera, order, then per element id (sorted) shown, hidden, state, element. */
export function frameDifferences(before: KeyFramesSide, after: KeyFramesSide, frameId: string, options: CompareOptions = {}): FrameDifference[] {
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
  const stills = { was: beforeStill, is: afterStill };
  if (!sameOrder(before.project, after.project, stills)) differences.push({ kind: 'order' });
  const ids = [...new Set([...Object.keys(beforeStill.states), ...Object.keys(afterStill.states)])].sort();
  for (const id of ids) differences.push(...elementDifferences(before, after, stills, id, options));
  return differences;
}

/** A key visual is the same when `after` has it with the same name, role and element, and that element's record is equal. */
function keyVisualChange(before: KeyFramesSide, after: KeyFramesSide, id: string, options: CompareOptions): ChangeKind {
  const was = before.sheet.keyVisuals.find((visual) => visual.id === id);
  const is = after.sheet.keyVisuals.find((visual) => visual.id === id);
  if (was === undefined) return is === undefined ? 'gone' : 'new';
  if (is === undefined) return 'gone';
  const sameEntry = was.name === is.name && was.role === is.role && was.elementId === is.elementId;
  return sameEntry && sameRecord(before.project, after.project, was.elementId, options) ? 'same' : 'changed';
}

/** Frames: `after`'s rows in order (same, changed or new), then `before`'s rows that are gone, in their order. Key visuals: `after`'s in order (same, changed, new), then gone ones. */
export function compareKeyFrames(before: KeyFramesSide, after: KeyFramesSide, options: CompareOptions = {}): KeyFramesComparison {
  const beforeFrames = new Set(before.sheet.rows.map((row) => row.snapshotId));
  const afterFrames = new Set(after.sheet.rows.map((row) => row.snapshotId));
  const kept: FrameChange[] = after.sheet.rows.map(({ snapshotId }) => {
    if (!beforeFrames.has(snapshotId)) return { frameId: snapshotId, change: 'new', differences: [] };
    const differences = frameDifferences(before, after, snapshotId, options);
    return { frameId: snapshotId, change: differences.length === 0 ? 'same' : 'changed', differences };
  });
  const gone: FrameChange[] = before.sheet.rows
    .filter((row) => !afterFrames.has(row.snapshotId))
    .map((row) => ({ frameId: row.snapshotId, change: 'gone', differences: [{ kind: 'missing' }] }));
  const beforeVisuals = new Set(before.sheet.keyVisuals.map((visual) => visual.id));
  const afterVisuals = new Set(after.sheet.keyVisuals.map((visual) => visual.id));
  const keyVisuals: KeyVisualChange[] = [
    ...after.sheet.keyVisuals.map((visual) => ({ id: visual.id, change: beforeVisuals.has(visual.id) ? keyVisualChange(before, after, visual.id, options) : ('new' as const) })),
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
    case 'order':
      return 'its elements lie on one another in another order (keep their order in "elements")';
    case 'shown':
      return `"${difference.elementId}" is new in it`;
    case 'hidden':
      return `"${difference.elementId}" is no longer in it`;
    case 'state':
      return `"${difference.elementId}" has another place or size`;
    case 'element':
      return `"${difference.elementId}" looks different (an element, its own icon and the colours of its tones look the same in every key frame: change them only when the element is in no fixed key frame)`;
  }
}

interface FaultContext {
  fixed: FixedInput;
  labels: ReadonlyMap<string, string>;
  options: CompareOptions;
}

function fixedFrameFault(before: KeyFramesSide, after: KeyFramesSide, frameId: string, context: FaultContext): string | null {
  const { fixed, labels } = context;
  const differences = frameDifferences(before, after, frameId, context.options);
  if (differences.length === 0) return null;
  const why = fixed.approved.includes(frameId) ? 'approved' : 'no note is about it';
  const head = `Key frame "${frameId}" (${labels.get(frameId) ?? '?'}) is fixed (${why})`;
  if (differences.some((difference) => difference.kind === 'missing')) return `${head} but is missing. Return it exactly as it was.`;
  return `${head} but changed: ${differences.map(differencePart).join('; ')}. Return it exactly as it was.`;
}

function fixedKeyVisualFault(before: KeyFramesSide, after: KeyFramesSide, id: string, options: CompareOptions): string | null {
  const was = before.sheet.keyVisuals.find((visual) => visual.id === id);
  const is = after.sheet.keyVisuals.find((visual) => visual.id === id);
  if (was === undefined) return null;
  if (is === undefined) return `Key visual "${id}" is fixed (no note names it) but is missing. Keep it in "keyVisuals" with the same element.`;
  if (was.name !== is.name || was.role !== is.role || was.elementId !== is.elementId) {
    return `Key visual "${id}" is fixed (no note names it) but changed: its name, role or element changed. Return it as it was.`;
  }
  if (sameRecord(before.project, after.project, was.elementId, options)) return null;
  return `Key visual "${id}" is fixed (no note names it) but changed: its element "${was.elementId}" looks different. Return it as it was.`;
}

/** The faults of an answer that changed fixed input, in words for the model; [] when it kept it. `options.palette`: the run's theme is the model's. */
export function fixedFrameFaults(before: KeyFramesSide, after: KeyFramesSide, fixed: FixedInput, options: CompareOptions = {}): string[] {
  const context: FaultContext = { fixed, labels: frameLabels(before.sheet), options };
  const frames = fixed.frames.map((id) => fixedFrameFault(before, after, id, context));
  const visuals = fixed.keyVisuals.map((id) => fixedKeyVisualFault(before, after, id, options));
  return [...frames, ...visuals].filter((fault): fault is string => fault !== null);
}
