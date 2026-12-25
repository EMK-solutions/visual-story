import { TONE_ROLES, type Camera, type Element, type ElementState, type Project, type Snapshot, type StateLook, type ToneRole } from '../types';
import { textVersionBase } from '../areas/texts';
import { isSpeakerOnly, sameStaging, stagingOf } from '../staging/types';
import { viewOf } from '../staging/viewport';
import { contentChanges } from './content-change';
import { movesInto, sameMove } from './moves';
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
  sheet: Pick<KeyFramesSheet, 'rows' | 'keyVisuals' | 'blocks'>;
}

export type ChangeKind = 'same' | 'changed' | 'new' | 'gone';

export type FrameDifference =
  | { kind: 'missing' }
  | { kind: 'segments'; before: string[]; after: string[] }
  /** The hint into it (its moves, text or keeps): free in a fixed frame, the frame before it may have changed. */
  | { kind: 'hint' }
  /** Its title: free in a fixed frame, as its hint. */
  | { kind: 'title' }
  /** Its layout with the speaker, or the shape of its story. No `camera` difference comes with it: the views do not compare. */
  | { kind: 'staging' }
  | { kind: 'camera' }
  /** Seen now, not before. */
  | { kind: 'shown'; elementId: string }
  /** Seen before, not now. */
  | { kind: 'hidden'; elementId: string }
  /** Place, size or another state field. */
  | { kind: 'state'; elementId: string }
  /** Its look in this still: the variant it shows (`ElementState.look`, TT P5); null is its own look. The same name on both sides: that variant looks different. */
  | { kind: 'look'; elementId: string; before: string | null; after: string | null }
  /** Its record: content, tone, look, …, the drawing of a `custom:` icon it uses, and with `palette` the colours of its tones. */
  | { kind: 'element'; elementId: string }
  /**
   * The move into it, only with `CompareOptions.moves` (animated drafts): `from` names the frames it comes from whose
   * move into it differs or is new (the transition, the stills it crosses, hidden places); `reveal`: its steps differ.
   */
  | { kind: 'move'; from: string[]; reveal: boolean };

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

/** What an update must keep as it was: key frames (approved ones also in `approved`) and key visuals, by id. */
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
  /** Fixed frames that get a new move from the frame before them anyway: only their reveal is held. */
  newMoves?: ReadonlySet<string>;
  /** The palette is the model's (theme "Let the model choose"): the colours (`project.theme.palette`) of the tones an element uses count as part of it. Omitted: false. */
  palette?: boolean;
  /** For the faults' words only: whether the model wrote an element as in the base answer (`writtenAlike`); a change of it then came from the engine. */
  isWrittenAlike?: (elementId: string) => boolean;
  /** For the faults' words only: the frames' labels (`1.2`) when `before` does not number them as the author sees them. Omitted: `frameLabels(before.sheet)`. */
  labels?: ReadonlyMap<string, string>;
  /** For the faults' words only: why input is fixed. `notes` (omitted): no note is about it; `scenes`: it belongs to kept scenes (a run of scenes, `scene-run.ts`). */
  fixedBy?: FixedBy;
  /** An animated draft (ADR-022): the move into a frame is part of it. Omitted: false, a storyboard's moves are made by code. */
  moves?: boolean;
  /** For the faults' words only: the move into a frame as the base answer writes it (`writtenMoveInto`). */
  writtenMove?: (frameId: string) => string | undefined;
}

type FixedBy = 'notes' | 'scenes';
/** The words that differ by what fixes the input. */
const FIXED_WORDS: Readonly<Record<FixedBy, { frame: string; visual: string; lastResort: string }>> = {
  notes: { frame: 'no note is about it', visual: 'no note names it', lastResort: 'list the note that needs the change in "notApplied"' },
  scenes: { frame: 'its scene is kept', visual: 'kept key frames show it', lastResort: 'leave the number that needs it out of the new key frames' },
};
const fixedWords = (options: CompareOptions) => FIXED_WORDS[options.fixedBy ?? 'notes'];

/** The templates a written value is made from, by name: those it uses at any depth, and those they use. */
function usedTemplates(value: unknown, templates: Json, found: ReadonlyMap<string, unknown> = new Map()): ReadonlyMap<string, unknown> {
  const names = entriesDeep(value).flatMap(([key, inner]) => (key === 'use' && typeof inner === 'string' && Object.hasOwn(templates, inner) ? [inner] : []));
  return names.reduce((known, name) => (known.has(name) ? known : usedTemplates(templates[name], templates, new Map([...known, [name, templates[name]]]))), found);
}

/** Whether an element is written the same in two answers (the values `parseAnswer` gives), by its id, with the templates it is made from; false when either lacks it. */
export function writtenAlike(before: unknown, after: unknown): (elementId: string) => boolean {
  const written = (answer: unknown): Map<string, string> => {
    const elements = isJson(answer) && Array.isArray(answer.elements) ? answer.elements.filter(isJson) : [];
    const templates = isJson(answer) && isJson(answer.templates) ? answer.templates : {};
    const textOf = (element: Json): string => stableJson({ element, templates: Object.fromEntries(usedTemplates(element, templates)) });
    return new Map(elements.filter((element) => typeof element.id === 'string').map((element) => [element.id as string, textOf(element)]));
  };
  const was = written(before);
  const is = written(after);
  return (elementId) => was.has(elementId) && was.get(elementId) === is.get(elementId);
}

const CUSTOM_ICON = /^custom:(.+)$/;
/** A colour of a drawing (`drawing.ts`, `DrawingFace`): `tone:<role>` takes the theme's colour of the role. */
const TONE_COLOUR = /^tone:(.+)$/;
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

type Json = Record<string, unknown>;
const isJson = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The tones a renderer uses for a kind when its element names none (`apps/story` components). */
const DEFAULT_TONES: Readonly<Record<string, readonly ToneRole[]>> = { list: ['primary'], marker: ['accent'], 'map-region': ['primary'] };
/** Tones a kind always uses, whatever it names: a map's land and regions without data are `neutral`. */
const ALWAYS_TONES: Readonly<Record<string, readonly ToneRole[]>> = { map: ['neutral'] };
/** A colour scale (`ColorScale`): its steps are made from its tone, `primary` when it names none. */
const isScaleWithoutTone = (value: unknown): boolean => isJson(value) && Array.isArray(value.breaks) && typeof value.min === 'number' && value.tone === undefined;

/** A legend shows its map's scale: the scale's tone (`primary` when it names none). */
function legendTones(project: Project, content: Json): ToneRole[] {
  const map = typeof content.mapId === 'string' ? elementOf(project, content.mapId) : undefined;
  const scale = map?.content.kind === 'map' ? map.content.scale : undefined;
  return scale === undefined ? [] : [scale.tone ?? 'primary'];
}

/** The roles of the `tone:<role>` colours of a drawing's parts and gradients, at any depth (a `custom:` icon is stroked in its element's colour). */
function toneColours(value: unknown): ToneRole[] {
  return entriesDeep(value)
    .map(([, inner]) => (typeof inner === 'string' ? TONE_COLOUR.exec(inner)?.[1] : undefined))
    .filter(isToneRole);
}

/** The `custom:` icons a record names and the tone roles it uses (named, the `tone:<role>` colours of its drawing, its kind's default when it names none, a legend's map scale), sorted, each once. */
function usesOf(project: Project, record: Json): { icons: string[]; tones: ToneRole[] } {
  const entries = entriesDeep(record);
  const icons = entries.map(([, value]) => (typeof value === 'string' ? CUSTOM_ICON.exec(value)?.[1] : undefined)).filter((name): name is string => name !== undefined);
  const named = entries.filter(([key, value]) => key === 'tone' && isToneRole(value)).map(([, value]) => value as ToneRole);
  const drawn = toneColours(record);
  const content = isJson(record.content) ? record.content : {};
  const kind = typeof content.kind === 'string' ? content.kind : '';
  const defaults = record.tone === undefined ? (DEFAULT_TONES[kind] ?? []) : [];
  const scales: ToneRole[] = entries.some(([, value]) => isScaleWithoutTone(value)) ? ['primary'] : [];
  const legend = kind === 'legend' ? legendTones(project, content) : [];
  return { icons: [...new Set(icons)].sort(), tones: [...new Set([...named, ...drawn, ...defaults, ...(ALWAYS_TONES[kind] ?? []), ...scales, ...legend])].sort() };
}

/**
 * An element's own record: everything but its id, `focusSnapshotId`, `anchor` and `template` (the link to its template,
 * TT P3: a version stored before P3 has none, and the link is no look). `anchor: 'view'` is derived from the
 * camera moves of the whole storyboard (`areas/anchor-fields.ts`), so a camera move in a noted frame can set it on an
 * element of a fixed one. In a still it lifts the element above the world (`apps/story` `view-layer.ts`), so it can change
 * which of two overlapping elements is on top; it stays out of the comparison all the same, or a change in another frame
 * would fault a fixed one (a known leak, in the phase file's Risks).
 */
function ownRecord(element: Element): Json {
  const { id: _id, focusSnapshotId: _focus, anchor: _anchor, template: _template, colorSlot: _slot, ...record } = element;
  return { ...record, content: withDefaultDecimals(element.content) };
}

/** A number with `decimals: 0` is written as one without: the player writes no decimals for both (`formatStat`), and assembly only adds them above 0. */
function withDefaultDecimals(content: Element['content']): Element['content'] {
  if (content.kind !== 'stat' || content.decimals !== 0) return content;
  const { decimals: _decimals, ...rest } = content;
  return rest;
}

/** An element's record as compared: its own record, with the drawings of its own icons and, with `palette`, its tones' colours. */
function recordText(project: Project, element: Element | undefined, options: CompareOptions): string | null {
  if (element === undefined) return null;
  const record = ownRecord(element);
  const uses = usesOf(project, record);
  const icons = Object.fromEntries(uses.icons.map((name) => [name, project.assets?.icons?.[name] ?? null]));
  const palette = options.palette === true ? Object.fromEntries(uses.tones.map((tone) => [tone, project.theme?.palette[tone] ?? null])) : {};
  return stableJson({ record, icons, palette });
}

const elementOf = (project: Project, id: string): Element | undefined => project.story.elements.find((element) => element.id === id);
const snapshotOf = (project: Project, id: string): Snapshot | undefined => project.story.snapshots.find((snapshot) => snapshot.id === id);
const isSeen = (state: ElementState | undefined): state is ElementState => state !== undefined && state.opacity > SEEN_OPACITY;

/** The same record on both sides (both missing counts as the same); `afterId` defaults to `id`. */
const sameRecord = (before: Project, after: Project, id: string | undefined, options: CompareOptions, afterId = id): boolean =>
  recordText(before, id === undefined ? undefined : elementOf(before, id), options) === recordText(after, afterId === undefined ? undefined : elementOf(after, afterId), options);

/** Ids the engine numbers in order of first appearance: an area's backdrop by look (`<area>--area`, `<area>--area-2`), a text's wording (`<id>--text-2`). The base the number is on, or null. */
function numberedBase(id: string): string | null {
  const backdrop = /^(.+--area)(?:-\d+)?$/.exec(id);
  return backdrop?.[1] ?? textVersionBase(id);
}

/** What an element of a still is matched by: its id, or for an engine-numbered one its base and its own record, so renumbering alone is never a difference. */
function matchKey(project: Project, id: string): string {
  const base = numberedBase(id);
  const element = base === null ? undefined : elementOf(project, id);
  return base === null || element === undefined ? id : `${base}#${stableJson(ownRecord(element))}`;
}

/** The ids of a still's states by match key. */
const keyedIds = (project: Project, still: Snapshot): Map<string, string> => new Map(Object.keys(still.states).map((id) => [matchKey(project, id), id]));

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
  // TT P5: the look is a difference of its own (`lookText`).
  fields.delete('look');
  return [...fields].every((field) => {
    const a = beforeFields[field];
    const b = afterFields[field];
    if (a === undefined || b === undefined) return a === b;
    return sameValue(a, b, BOX_FIELDS.has(field) ? boxTolerance : STATE_TOLERANCE);
  });
}

/** A still's look as compared (TT P5): the look and, with `palette`, the theme colours of the tones it names. */
function lookText(project: Project, look: StateLook | undefined, options: CompareOptions): string {
  const tones = look === undefined ? [] : [look.tone, look.border?.tone, look.fill?.tone].filter((tone): tone is ToneRole => tone !== undefined);
  const palette = options.palette === true ? Object.fromEntries(tones.map((tone) => [tone, project.theme?.palette[tone] ?? null])) : {};
  return stableJson({ look: look ?? null, palette });
}

function sameCamera(a: Camera, b: Camera): boolean {
  return (['x', 'y', 'width', 'height'] as const).every((field) => Math.abs(a[field] - b[field]) <= BOX_TOLERANCE);
}

/** Whether the outputs of two stories have one size. Else every place in one means something else in the other. */
const sameOutput = ({ frame: a }: Project, { frame: b }: Project): boolean => a.designWidth === b.designWidth && a.designHeight === b.designHeight;

/** The layout of a frame, else its camera; one that the speaker fills has none of its own. */
function viewDifferences(before: Project, after: Project, was: Snapshot, is: Snapshot): FrameDifference[] {
  if (!sameOutput(before, after) || !sameStaging(stagingOf(was), stagingOf(is))) return [{ kind: 'staging' }];
  if (isSpeakerOnly(is) || sameCamera(viewOf(before, was).camera, viewOf(after, is).camera)) return [];
  return [{ kind: 'camera' }];
}

const sameList = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((id, index) => id === b[index]);

/** The ids one element has in the two stills (one may be missing). */
interface MatchedIds {
  was?: string;
  is?: string;
}

/** Elements by their ids before and after. */
interface ElementIds {
  was: readonly string[];
  is: readonly string[];
}

/** The differences of one element in one frame, in the order shown, hidden, state, look, element; named by its id after (before when it is hidden). */
function elementDifferences(before: KeyFramesSide, after: KeyFramesSide, stills: { was: Snapshot; is: Snapshot }, ids: MatchedIds, options: CompareOptions): FrameDifference[] {
  const was = ids.was === undefined ? undefined : stills.was.states[ids.was];
  const is = ids.is === undefined ? undefined : stills.is.states[ids.is];
  if (!isSeen(was) && !isSeen(is)) return [];
  if (!isSeen(was)) return [{ kind: 'shown', elementId: ids.is ?? '' }];
  if (!isSeen(is)) return [{ kind: 'hidden', elementId: ids.was ?? '' }];
  const elementId = ids.is ?? '';
  const differences: FrameDifference[] = [];
  const isChild = elementOf(before.project, ids.was ?? '')?.parentId !== undefined;
  // The boxes under a speaker who fills both follow the view of the neighbour: they move with it, and nobody sees them.
  const isCovered = isSpeakerOnly(stills.was) && isSpeakerOnly(stills.is);
  if (!isCovered && !sameState(was, is, isChild)) differences.push({ kind: 'state', elementId });
  if (lookText(before.project, was.look, options) !== lookText(after.project, is.look, options)) {
    differences.push({ kind: 'look', elementId, before: was.look?.variant ?? null, after: is.look?.variant ?? null });
  }
  if (!sameRecord(before.project, after.project, ids.was, options, ids.is)) differences.push({ kind: 'element', elementId });
  return differences;
}

/** The differences of the elements of two stills, matched by `matchKey`, in key order; `only`: of the elements named there. */
function stillDifferences(before: KeyFramesSide, after: KeyFramesSide, stills: { was: Snapshot; is: Snapshot }, options: CompareOptions, only?: ElementIds): FrameDifference[] {
  const named = (keyed: Map<string, string>, ids: readonly string[] | undefined): Map<string, string> => (ids === undefined ? keyed : new Map([...keyed].filter(([, id]) => ids.includes(id))));
  const wasIds = named(keyedIds(before.project, stills.was), only?.was);
  const isIds = named(keyedIds(after.project, stills.is), only?.is);
  const keys = [...new Set([...wasIds.keys(), ...isIds.keys()])].sort();
  return keys.flatMap((key) => elementDifferences(before, after, stills, { was: wasIds.get(key), is: isIds.get(key) }, options));
}

/** The id an element of a key frame has after, matched as `frameDifferences` matches; null when it is not in that still. */
export function matchedElementId(before: KeyFramesSide, after: KeyFramesSide, frameId: string, id: string): string | null {
  const still = snapshotOf(after.project, frameId);
  return still === undefined ? null : (keyedIds(after.project, still).get(matchKey(before.project, id)) ?? null);
}

/** Whether the named elements of a key frame differ in nothing `frameDifferences` sees; `ids`: theirs before and after. False when a side does not have the frame. */
export function elementsAlike(before: KeyFramesSide, after: KeyFramesSide, frameId: string, ids: ElementIds, options: CompareOptions = {}): boolean {
  const was = snapshotOf(before.project, frameId);
  const is = snapshotOf(after.project, frameId);
  return was !== undefined && is !== undefined && stillDifferences(before, after, { was, is }, options, ids).length === 0;
}

type SheetRow = KeyFramesSheet['rows'][number];

/** The differences of a frame's row: its segments, the hint into it, its title. */
function rowDifferences(beforeRow: SheetRow | undefined, afterRow: SheetRow): FrameDifference[] {
  const differences: FrameDifference[] = [];
  const beforeSegments = beforeRow?.segmentIds ?? [];
  if (!sameList(beforeSegments, afterRow.segmentIds)) differences.push({ kind: 'segments', before: [...beforeSegments], after: [...afterRow.segmentIds] });
  if (beforeRow !== undefined && stableJson(beforeRow.hint) !== stableJson(afterRow.hint)) differences.push({ kind: 'hint' });
  if (beforeRow !== undefined && beforeRow.title !== afterRow.title) differences.push({ kind: 'title' });
  return differences;
}

/** The move into the frame, when moves count and both sides have the frame's row. */
function moveDifferences(before: Project, after: Project, frameId: string, options: CompareOptions): FrameDifference[] {
  if (options.moves !== true) return [];
  const [was, is] = [before, after].map((project) => movesInto(project, frameId, (id) => matchKey(project, id)));
  if (was === undefined || is === undefined) return [];
  // A move that is gone is no difference: the frames no longer follow each other, so another move comes in.
  const from = [...is.into].filter(([source, move]) => !sameMove(move, was.into.get(source))).map(([source]) => source);
  const reveal = !sameMove(was.reveal, is.reveal);
  return from.length === 0 && !reveal ? [] : [{ kind: 'move', from, reveal }];
}

/** [] when the frame is the same (Decision 4); `[{ kind: 'missing' }]` when `after` has no row for it. With another layout the elements are compared by their content alone (`contentChanges`); with another shape, or a speaker who fills one of the two, not at all. Order: segments, hint, title, staging or camera, then per element (by id; an engine-numbered one by its base and record) shown, hidden, state, look, element, and last the move (`options.moves`). */
export function frameDifferences(before: KeyFramesSide, after: KeyFramesSide, frameId: string, options: CompareOptions = {}): FrameDifference[] {
  const beforeRow = before.sheet.rows.find((row) => row.snapshotId === frameId);
  const afterRow = after.sheet.rows.find((row) => row.snapshotId === frameId);
  const beforeStill = snapshotOf(before.project, frameId);
  const afterStill = snapshotOf(after.project, frameId);
  if (afterRow === undefined || afterStill === undefined) return [{ kind: 'missing' }];
  const differences = rowDifferences(beforeRow, afterRow);
  const moves = beforeRow === undefined ? [] : moveDifferences(before.project, after.project, frameId, options);
  if (beforeStill === undefined) return [...differences, { kind: 'camera' }, ...moves];
  const views = viewDifferences(before.project, after.project, beforeStill, afterStill);
  if (!sameOutput(before.project, after.project)) return [...differences, ...views, ...moves];
  if (views.some(({ kind }) => kind === 'staging')) {
    const isCovered = isSpeakerOnly(beforeStill) || isSpeakerOnly(afterStill);
    return [...differences, ...views, ...(isCovered ? [] : contentChanges(before.project, after.project, beforeStill, afterStill)), ...moves];
  }
  return [...differences, ...views, ...stillDifferences(before, after, { was: beforeStill, is: afterStill }, options), ...moves];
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

/**
 * What to write on a number of a fixed frame to keep it, from the base's assembled number: its shared width (only when the
 * engine gave it one: a number with its own `width` keeps it, `areas/stat-widths.ts`) and its decimals. Without a width to
 * copy, the change may not come from the numbers beside it, so the model is told what else to do (`FIXED_WORDS`).
 */
function numberAdvice(before: KeyFramesSide, elementId: string, options: CompareOptions): string {
  const content = elementOf(before.project, elementId)?.content;
  if (content?.kind !== 'stat') return 'keep the other key frames that show it as they were';
  const decimals = `"decimals": ${content.decimals ?? 0}`;
  const shared = 'numbers side by side share one width across the story, and a number keeps the decimals it has anywhere';
  if (content.sizedBy === 'box' && typeof content.width === 'number') return `${shared}: set "width": ${content.width} and ${decimals} on "${elementId}" to keep this frame`;
  return `${shared}: set ${decimals} on "${elementId}" to keep this frame; if it still changes, ${fixedWords(options).lastResort}`;
}

/** Why an element the model wrote as before looks different: the engine changed it because of another key frame. */
function engineChange(before: KeyFramesSide, elementId: string, options: CompareOptions): string {
  return `"${elementId}" looks different though it is written as before: the engine changed it because of another key frame (${numberAdvice(before, elementId, options)})`;
}

/** The words of a look of a still: a variant by name, or the element's own look. */
const lookWords = (variant: string | null): string => (variant === null ? 'its own look' : `the variant "${variant}"`);

/** A look difference in words for the model (TT P5). */
function lookPart(difference: { elementId: string; before: string | null; after: string | null }): string {
  const { elementId, before, after } = difference;
  if (before !== after) return `"${elementId}" shows ${lookWords(after)} instead of ${lookWords(before)}`;
  return after === null ? `"${elementId}" has another look` : `"${elementId}" has another look in the variant "${after}"`;
}

/** One difference of a fixed frame in words for the model. */
function differencePart(difference: FrameDifference, before: KeyFramesSide, options: CompareOptions): string {
  if (difference.kind === 'element' && options.isWrittenAlike?.(difference.elementId) === true) return engineChange(before, difference.elementId, options);
  switch (difference.kind) {
    case 'missing':
      return 'it is missing';
    case 'segments':
      return `it covers ${difference.after.join(', ')} instead of ${difference.before.join(', ')}`;
    case 'hint':
      return 'the hint into it changed';
    case 'title':
      return 'its title changed';
    case 'staging':
      return 'its layout changed';
    case 'camera':
      return 'its camera moved';
    case 'shown':
      return `"${difference.elementId}" is new in it`;
    case 'hidden':
      return `"${difference.elementId}" is no longer in it`;
    case 'state':
      return `"${difference.elementId}" has another place or size`;
    case 'look':
      return lookPart(difference);
    case 'move':
      return 'the move into it changed';
    case 'element':
      return `"${difference.elementId}" looks different (an element, its own icon and the colours of its tones look the same in every key frame: change them only when the element is in no fixed key frame)`;
  }
}

interface FaultContext {
  fixed: FixedInput;
  labels: ReadonlyMap<string, string>;
  options: CompareOptions;
}

/** Whether the move from `source` may change: the pair is new, or that frame looks different (ADR-022). */
function isMoveFree(before: KeyFramesSide, after: KeyFramesSide, frameId: string, source: string, options: CompareOptions): boolean {
  if (!movesInto(before.project, frameId, (id) => matchKey(before.project, id)).into.has(source)) return true;
  return frameDifferences(before, after, source, { ...options, moves: false }).some((difference) => difference.kind !== 'hint' && difference.kind !== 'title');
}

/** The difference with the moves that may change taken out; the reveal of a fixed frame always stays. */
function keptMove(before: KeyFramesSide, after: KeyFramesSide, frameId: string, difference: FrameDifference, options: CompareOptions): FrameDifference[] {
  if (difference.kind !== 'move') return [difference];
  const from = options.newMoves?.has(frameId) ? [] : difference.from.filter((source) => !isMoveFree(before, after, frameId, source, options));
  return from.length === 0 && !difference.reveal ? [] : [{ ...difference, from }];
}

/** How to keep the move, in words for the model. */
function moveAdvice(frameId: string, options: CompareOptions): string {
  const written = options.writtenMove?.(frameId);
  return written === undefined ? ' Keep its transition and its reveal as they were.' : ` Keep it as it was: ${written}`;
}

/**
 * The differences a fixed frame must not have. Decision 4: the hint into it may change (the frame before it may have
 * changed), and so may its title; with `options.moves` the move from a frame that is new before it or looks different.
 */
export function fixedFrameDifferences(before: KeyFramesSide, after: KeyFramesSide, frameId: string, options: CompareOptions = {}): FrameDifference[] {
  const found = frameDifferences(before, after, frameId, options).filter((difference) => difference.kind !== 'hint' && difference.kind !== 'title');
  return found.flatMap((difference) => keptMove(before, after, frameId, difference, options));
}

function fixedFrameFault(before: KeyFramesSide, after: KeyFramesSide, frameId: string, context: FaultContext): string | null {
  const { fixed, labels } = context;
  const differences = fixedFrameDifferences(before, after, frameId, context.options);
  if (differences.length === 0) return null;
  const why = fixed.approved.includes(frameId) ? 'approved' : fixedWords(context.options).frame;
  const head = `Key frame "${frameId}" (${labels.get(frameId) ?? '?'}) is fixed (${why})`;
  if (differences.some((difference) => difference.kind === 'missing')) return `${head} but is missing. Keep it, and the beat that shows it.`;
  return `${head} but changed: ${differences.map((difference) => differencePart(difference, before, context.options)).join('; ')}. It must look exactly as it was.${differences.some((difference) => difference.kind === 'move') ? moveAdvice(frameId, context.options) : ''}`;
}

function fixedKeyVisualFault(before: KeyFramesSide, after: KeyFramesSide, id: string, options: CompareOptions): string | null {
  const was = before.sheet.keyVisuals.find((visual) => visual.id === id);
  const is = after.sheet.keyVisuals.find((visual) => visual.id === id);
  if (was === undefined) return null;
  const why = fixedWords(options).visual;
  if (is === undefined) return `Key visual "${id}" is fixed (${why}) but is missing. Keep it in "keyVisuals" with the same element.`;
  if (was.name !== is.name || was.role !== is.role || was.elementId !== is.elementId) {
    return `Key visual "${id}" is fixed (${why}) but changed: its name, role or element changed. Keep it as it was.`;
  }
  if (sameRecord(before.project, after.project, was.elementId, options)) return null;
  return `Key visual "${id}" is fixed (${why}) but changed: its element "${was.elementId}" looks different. It must look as it was.`;
}

/** The faults of an answer that changed fixed input, in words for the model; [] when it kept it. `options.palette`: the run's theme is the model's. */
export function fixedFrameFaults(before: KeyFramesSide, after: KeyFramesSide, fixed: FixedInput, options: CompareOptions = {}): string[] {
  const context: FaultContext = { fixed, labels: options.labels ?? frameLabels(before.sheet), options };
  const frames = fixed.frames.map((id) => fixedFrameFault(before, after, id, context));
  const visuals = fixed.keyVisuals.map((id) => fixedKeyVisualFault(before, after, id, options));
  return [...frames, ...visuals].filter((fault): fault is string => fault !== null);
}
