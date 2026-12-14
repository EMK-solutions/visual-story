import { z } from 'zod';
import { layoutEntry } from './layouts/catalogue';
import { VIA_KEYS, type ViaKey } from './layouts/via';
import { MAX_GRID_COLUMNS, MIN_GRID_COLUMNS, SPEC_CELLS, SPEC_DIRECTIONS, SPEC_LAYOUT_NAMES, SPEC_LOOKS, SPEC_OTHERS, SPEC_REVEALS, SPEC_SIZES, SPEC_TITLE_LAYOUTS } from './spec-fields';
import { SPEC_STATUSES } from './spec-items';
import { lineSegments } from './speech';
import { layoutOf, specLabel, type SpecCell, type SpecDirection, type SpecItem, type SpecKeySnapshot, type SpecLayout, type SpecLook, type SpecOthers, type SpecReveal, type SpecSize, type SpecStatus, type SpecVia, type StoryboardSpec } from './storyboard-spec';
import { TONE_ROLES, type ToneRole } from './types';
import type { TitleLayout } from './verbs/place-types';

/**
 * The storyboard spec as the JSON a model answers in. Property order is the order
 * the model writes in, so it picks the layout before the content. Every property
 * is there; null or an empty array means none.
 */

const MAX_SCENES = 3;
/** An overview and four or five parts of it, each with a way back, and the pictures around them. */
const MAX_SNAPSHOTS_PER_SCENE = 12;
const MAX_LABEL = 80;
const MAX_NAME = 40;
const MAX_TITLE_ITEMS = 4;
const MAX_ITEMS = 9;
const MAX_SUB_ITEMS = 6;
const MAX_GROUPS = 4;
const MAX_SAY = 18;
/** Letters of a say line; when a reply is read, of each segment of it. */
const MAX_LINE = 240;
/** Longer than a caption may be, so the checker can say by how much. */
const MAX_CAPTION = 120;

/** None. A model reply may also leave the property out: some providers drop nulls. */
type None = null | undefined;

export interface DraftItem {
  label: string;
  icon?: string | None;
  tone?: ToneRole | None;
  status?: SpecStatus | None;
  caption?: string | None;
}

export interface DraftBodyItem extends DraftItem {
  subItems?: DraftItem[] | None;
}

export interface DraftSnapshot {
  name: string;
  /** None is the same as `in-place`. */
  via?: ViaKey | None;
  /** For `zoom-into`: the label of the element on screen the camera moves into. */
  zoomInto?: string | None;
  /** With `zoom-into` or `back` and nothing listed, it lays out nothing. */
  layout: SpecLayout;
  title: DraftItem[];
  titleLayout?: TitleLayout | None;
  main?: DraftItem | None;
  mainLook?: SpecLook | None;
  items: DraftBodyItem[];
  columns?: DraftBodyItem[][] | None;
  rows?: DraftBodyItem[][] | None;
  headers?: DraftBodyItem[] | None;
  gridColumns?: number | None;
  widths?: number[] | None;
  heights?: number[] | None;
  at?: SpecCell[] | None;
  direction?: SpecDirection | None;
  numbers?: boolean | None;
  others?: SpecOthers | None;
  look?: SpecLook | None;
  size?: SpecSize | None;
  /** The label of one element of the picture. */
  bigger?: string | None;
  reveal?: SpecReveal | None;
  lines?: boolean | None;
  say: string[];
}

export interface SpecDraft {
  title: string;
  style?: string | None;
  lengthSeconds?: number | None;
  scenes: Array<{ title: string; snapshots: DraftSnapshot[] }>;
}

type Optionality = <T extends z.ZodType>(schema: T) => z.ZodType<z.output<T> | null | undefined>;

const oneOf = <Value extends string>(values: readonly Value[]) => z.enum(values as readonly [Value, ...Value[]]);

/** What differs between the drafts a model answers in. */
interface DraftShape<Line> {
  optional: Optionality;
  /** Fewest say lines. 0 for a reply: the checker then fills them in or asks for them in plain words. */
  minLines: number;
  /** One say line: words, or the numbers of the segments of a given script. */
  line: z.ZodType<Line>;
  maxScenes: number;
}

function snapshotSchema<Line>({ optional, minLines, line }: DraftShape<Line>) {
  const say = z.array(line).min(minLines);
  const label = z.string().min(1).max(MAX_LABEL);
  const item = z.object({ label, icon: optional(z.string().max(MAX_NAME)), tone: optional(oneOf(TONE_ROLES)), status: optional(oneOf(SPEC_STATUSES)), caption: optional(z.string().max(MAX_CAPTION)) });
  const bodyItems = z.array(item.extend({ subItems: optional(z.array(item).max(MAX_SUB_ITEMS)) })).max(MAX_ITEMS);
  const groups = optional(z.array(bodyItems).max(MAX_GROUPS));
  const percents = optional(z.array(z.number().min(0).max(100)).max(MAX_ITEMS));
  return z.object({
    name: z.string().min(1).max(MAX_NAME),
    via: optional(oneOf(VIA_KEYS)),
    zoomInto: optional(z.string().max(MAX_LABEL)),
    layout: oneOf(SPEC_LAYOUT_NAMES),
    title: z.array(item).max(MAX_TITLE_ITEMS),
    titleLayout: optional(oneOf(SPEC_TITLE_LAYOUTS)),
    main: optional(item),
    mainLook: optional(oneOf(SPEC_LOOKS)),
    items: bodyItems,
    columns: groups,
    rows: groups,
    headers: optional(bodyItems),
    gridColumns: optional(z.number().int().min(MIN_GRID_COLUMNS).max(MAX_GRID_COLUMNS)),
    widths: percents,
    heights: percents,
    at: optional(z.array(z.object({ label, cell: oneOf(SPEC_CELLS) })).max(MAX_ITEMS)),
    direction: optional(oneOf(SPEC_DIRECTIONS)),
    numbers: optional(z.boolean()),
    others: optional(oneOf(SPEC_OTHERS)),
    look: optional(oneOf(SPEC_LOOKS)),
    size: optional(oneOf(SPEC_SIZES)),
    bigger: optional(z.string().max(MAX_LABEL)),
    reveal: optional(oneOf(SPEC_REVEALS)),
    lines: optional(z.boolean()),
    say: say.max(MAX_SAY),
  });
}

/** A say line as a reply may have it: each of its segments is as long as a line at most. */
const readLine = z.string().superRefine((line, context) => {
  if (lineSegments(line).some((segment) => segment.length > MAX_LINE)) context.addIssue({ code: 'too_big', origin: 'string', maximum: MAX_LINE, inclusive: true });
});

/** The schema of a draft, for this file and `narration-draft.ts`. */
export function draftSchema<Line>(shape: DraftShape<Line>) {
  const { optional, maxScenes } = shape;
  const scene = z.object({ title: z.string().min(1).max(60), snapshots: z.array(snapshotSchema(shape)).min(1).max(MAX_SNAPSHOTS_PER_SCENE) });
  return z.object({
    title: z.string().min(1).max(MAX_LABEL),
    style: optional(z.string().max(60)),
    lengthSeconds: optional(z.number().int().min(10).max(600)),
    scenes: z.array(scene).min(1).max(maxScenes),
  });
}

const notAppliedEntry = z.object({ where: z.string().min(1).max(12), partly: z.boolean(), reason: z.string().min(1).max(300) });

/** The notes of a revision it could not carry out, by key snapshot (`1.2`), and why. `partly`: the rest of the note was carried out. */
export const notAppliedSchema = z.array(notAppliedEntry).max(60);

/** The same, read from a reply: a provider that drops fields may leave `partly` out. */
export const notAppliedReplySchema = z
  .array(notAppliedEntry.extend({ partly: z.boolean().nullish() }).transform((entry) => ({ ...entry, partly: entry.partly ?? false })))
  .max(60);

/** A draft as far as its camera moves go. */
interface CameraDraft {
  scenes: ReadonlyArray<{ snapshots: ReadonlyArray<Pick<DraftSnapshot, 'via' | 'zoomInto'>> }>;
}

/** Refuses a `zoom-into` that does not say into what. */
export function checkZoomInto(draft: CameraDraft, context: z.RefinementCtx): void {
  draft.scenes.forEach((scene, sceneIndex) =>
    scene.snapshots.forEach(({ via, zoomInto }, index) => {
      if (via !== 'zoom-into' || zoomInto?.trim()) return;
      context.addIssue({ code: 'custom', path: ['scenes', sceneIndex, 'snapshots', index, 'zoomInto'], message: 'name the element on screen that the camera zooms into' });
    }),
  );
}

export const specDraftSchema: z.ZodType<SpecDraft> = draftSchema({ optional: (schema) => schema.nullish(), minLines: 0, line: readLine, maxScenes: MAX_SCENES }).superRefine(checkZoomInto);

/** The draft's JSON Schema for models that constrain output to one. Every property is required; null means none. */
export function specDraftJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(strictDraft(z.string().max(MAX_LINE)), { unrepresentable: 'any' }) as Record<string, unknown>;
}

/**
 * The revision reply: a whole draft, plus the notes it could not carry out. A say line has no limit here:
 * the limit is per segment, and a model bound to the schema would cut the author's text without a word.
 * `specDraftSchema` checks it when the reply is read.
 */
export function revisionDraftJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(strictDraft(z.string()).extend({ notApplied: notAppliedSchema }), { unrepresentable: 'any' }) as Record<string, unknown>;
}

const strictDraft = (line: z.ZodType<string>) => draftSchema({ optional: (schema) => schema.nullable(), minLines: 1, line, maxScenes: MAX_SCENES });

/** What is wrong with a draft's shape, naming the key snapshot: `1.2 widths: …`. */
export function draftShapeIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => `${pathName(issue.path)}: ${issue.message}`);
}

/** `scenes.0.snapshots.1.items.2.label` → `1.2 items 3 label`. */
function pathName(path: readonly PropertyKey[]): string {
  const [scenes, scene, snapshots, snapshot, ...rest] = path;
  const words = (parts: readonly PropertyKey[]): string => parts.map((part) => (typeof part === 'number' ? part + 1 : String(part))).join(' ');
  if (scenes !== 'scenes' || typeof scene !== 'number') return words(path) || 'spec';
  if (snapshots !== 'snapshots' || typeof snapshot !== 'number') return `scene ${words(path.slice(1))}`;
  return [specLabel(scene, snapshot), words(rest)].filter(Boolean).join(' ');
}

/**
 * Fixes slips a model makes in writing, never in meaning: spaces, an icon without
 * its prefix, empty columns, a list given twice, shares (0.2) instead of
 * percentages (20), blank rows in a say line. The checker answers everything else.
 */
export function normaliseDraft(draft: SpecDraft): SpecDraft {
  return {
    title: draft.title.trim(),
    style: draft.style?.trim() || null,
    lengthSeconds: draft.lengthSeconds ?? null,
    scenes: draft.scenes.map((scene) => ({ title: scene.title.trim(), snapshots: scene.snapshots.map(normaliseSnapshot) })),
  };
}

function normaliseSnapshot(draft: DraftSnapshot): DraftSnapshot {
  return withoutRepeats({
    ...draft,
    name: draft.name.trim(),
    zoomInto: draft.zoomInto?.trim() || null,
    bigger: draft.bigger?.trim() || null,
    title: draft.title.map(tidyItem),
    main: draft.main ? tidyItem(draft.main) : null,
    items: draft.items.map(tidyBodyItem),
    columns: tidyGroups(draft.columns),
    rows: tidyGroups(draft.rows),
    headers: draft.headers?.length ? draft.headers.map(tidyBodyItem) : null,
    widths: percentages(draft.widths),
    heights: percentages(draft.heights),
    at: draft.at?.length ? draft.at.map(({ label, cell }) => ({ label: label.trim(), cell })) : null,
    say: draft.say.map((line) => lineSegments(line).join('\n').trim()).filter((line) => line !== ''),
  });
}

function tidyItem({ label, icon, tone, status, caption }: DraftItem): DraftItem {
  const name = icon?.trim().toLowerCase();
  return { label: label.trim(), icon: name ? (name.includes(':') ? name : `lucide:${name}`) : null, tone: tone ?? null, status: status ?? null, caption: caption?.trim() || null };
}

function tidyBodyItem(item: DraftBodyItem): DraftBodyItem {
  return { ...tidyItem(item), subItems: item.subItems?.length ? item.subItems.map(tidyItem) : null };
}

function tidyGroups(groups: DraftBodyItem[][] | None): DraftBodyItem[][] | null {
  const filled = (groups ?? []).filter((group) => group.length > 0).map((group) => group.map(tidyBodyItem));
  return filled.length > 0 ? filled : null;
}

/** Shares that add up to 1 become percentages. */
function percentages(values: number[] | None): number[] | null {
  if (!values?.length) return null;
  const sum = values.reduce((total, value) => total + value, 0);
  return Math.abs(sum - 1) < 0.015 ? values.map((value) => Math.round(value * 10000) / 100) : values;
}

/** When `items` repeat the labels of the columns or rows, the list the layout does not read goes; a layout that reads both keeps the columns or rows. */
function withoutRepeats(draft: DraftSnapshot): DraftSnapshot {
  const reads = layoutEntry(toSnapshot(draft))?.reads ?? [];
  const repeats = (groups: DraftBodyItem[][] | None): boolean => groups != null && labelsOf(groups.flat()) === labelsOf(draft.items);
  return (['columns', 'rows'] as const).reduce<DraftSnapshot>((next, field) => {
    if (next.items.length === 0 || !repeats(next[field])) return next;
    return reads.includes(field) ? { ...next, items: [] } : { ...next, [field]: null };
  }, draft);
}

const labelsOf = (items: readonly DraftItem[]): string => JSON.stringify(items.map((item) => item.label.toLowerCase()));

/** The draft as a spec, its slips fixed. */
export function toSpec(draft: SpecDraft): StoryboardSpec {
  const tidy = normaliseDraft(draft);
  return {
    title: tidy.title,
    ...(tidy.style ? { style: tidy.style } : {}),
    ...(tidy.lengthSeconds != null ? { lengthSeconds: tidy.lengthSeconds } : {}),
    scenes: tidy.scenes.map((scene, sceneIndex) => ({
      title: scene.title,
      // The story starts on an empty frame, so there is nothing to move on from.
      snapshots: scene.snapshots.map((snapshot, index) => toSnapshot(sceneIndex + index === 0 && snapshot.via === 'move-on' ? { ...snapshot, via: null } : snapshot)),
    })),
  };
}

/** `zoomInto` alone is a zoom too. */
function draftVia({ via, zoomInto }: DraftSnapshot): SpecVia | undefined {
  if (via === 'move-on' || via === 'back') return { move: via };
  return via !== 'in-place' && zoomInto ? { move: 'zoom', into: zoomInto } : undefined;
}

/** A title alone has no body to lay out, but a draft must name a layout. */
const isTitleOnly = (draft: DraftSnapshot): boolean => draft.title.length > 0 && isEmpty(draft);

const isEmpty = (draft: DraftSnapshot): boolean => !draft.main && draft.items.length === 0 && !draft.columns && !draft.rows;

/** A zoom shows its element alone, and back the earlier picture: there is nothing to lay out. */
const isCameraOnly = (draft: DraftSnapshot, via: SpecVia | undefined): boolean => isEmpty(draft) && (via?.move === 'zoom' || via?.move === 'back');

const withoutLayoutFields = (draft: DraftSnapshot): DraftSnapshot => ({ ...draft, mainLook: null, gridColumns: null, widths: null, heights: null, at: null, headers: null, direction: null, numbers: null, lines: null });

function toSnapshot(written: DraftSnapshot): SpecKeySnapshot {
  const via = draftVia(written);
  const draft = isCameraOnly(written, via) ? withoutLayoutFields(written) : written;
  return {
    name: draft.name,
    ...(via ? { via } : {}),
    ...(isTitleOnly(draft) || isCameraOnly(draft, via) ? {} : { layout: draft.layout }),
    ...(draft.title.length > 0 ? { title: draft.title.map(toItem) } : {}),
    ...(draft.titleLayout ? { titleLayout: draft.titleLayout } : {}),
    ...(draft.main ? { main: toItem(draft.main) } : {}),
    ...(draft.mainLook ? { mainLook: draft.mainLook } : {}),
    items: draft.items.map(toItem),
    ...(draft.columns ? { columns: draft.columns.map((column) => column.map(toItem)) } : {}),
    ...(draft.rows ? { rows: draft.rows.map((row) => row.map(toItem)) } : {}),
    ...(draft.headers ? { headers: draft.headers.map(toItem) } : {}),
    ...(draft.gridColumns != null ? { gridColumns: draft.gridColumns } : {}),
    ...(draft.widths ? { widths: draft.widths } : {}),
    ...(draft.heights ? { heights: draft.heights } : {}),
    ...(draft.at ? { at: draft.at } : {}),
    ...(draft.direction ? { direction: draft.direction } : {}),
    ...(draft.numbers != null ? { numbers: draft.numbers } : {}),
    ...(draft.others ? { others: draft.others } : {}),
    ...(draft.look ? { look: draft.look } : {}),
    ...(draft.size ? { size: draft.size } : {}),
    ...(draft.bigger ? { bigger: draft.bigger } : {}),
    ...(draft.reveal ? { reveal: draft.reveal } : {}),
    ...(draft.lines != null ? { lines: draft.lines } : {}),
    say: draft.say,
  };
}

function toItem({ label, icon, tone, status, caption, subItems }: DraftBodyItem): SpecItem {
  return { label, ...(icon ? { icon } : {}), ...(tone ? { tone } : {}), ...(status ? { status } : {}), ...(caption ? { caption } : {}), ...(subItems?.length ? { subItems: subItems.map(toItem) } : {}) };
}

/** The spec in the draft's JSON shape: every property present, null for none. A layout the spec leaves out is written out. */
export function toDraft(spec: StoryboardSpec): SpecDraft {
  return {
    title: spec.title,
    style: spec.style ?? null,
    lengthSeconds: spec.lengthSeconds ?? null,
    scenes: spec.scenes.map((scene) => ({ title: scene.title, snapshots: scene.snapshots.map(draftSnapshot) })),
  };
}

/** The layout a draft must name. A `main` alone does not say which, so it reads as a ring. */
function draftLayout(snapshot: SpecKeySnapshot): SpecLayout {
  return layoutOf(snapshot) ?? (snapshot.main ? 'ring' : 'center');
}

const viaKey = (via: SpecVia | undefined): ViaKey | null => (via?.move === 'zoom' ? 'zoom-into' : (via?.move ?? null));

function draftSnapshot(snapshot: SpecKeySnapshot): DraftSnapshot {
  return {
    name: snapshot.name ?? '',
    via: viaKey(snapshot.via),
    zoomInto: snapshot.via?.move === 'zoom' ? snapshot.via.into : null,
    layout: draftLayout(snapshot),
    title: (snapshot.title ?? []).map(draftItem),
    titleLayout: snapshot.titleLayout ?? null,
    main: snapshot.main ? draftItem(snapshot.main) : null,
    mainLook: snapshot.mainLook ?? null,
    items: snapshot.items.map(draftBodyItem),
    columns: snapshot.columns?.map((column) => column.map(draftBodyItem)) ?? null,
    rows: snapshot.rows?.map((row) => row.map(draftBodyItem)) ?? null,
    headers: snapshot.headers?.map(draftBodyItem) ?? null,
    gridColumns: snapshot.gridColumns ?? null,
    widths: snapshot.widths ?? null,
    heights: snapshot.heights ?? null,
    at: snapshot.at ?? null,
    direction: snapshot.direction ?? null,
    numbers: snapshot.numbers ?? null,
    others: snapshot.others ?? null,
    look: snapshot.look ?? null,
    size: snapshot.size ?? null,
    bigger: snapshot.bigger ?? null,
    reveal: snapshot.reveal ?? null,
    lines: snapshot.lines ?? null,
    say: snapshot.say,
  };
}

function draftItem({ label, icon, tone, status, caption }: SpecItem): DraftItem {
  return { label, icon: icon?.replace(/^lucide:/, '') ?? null, tone: tone ?? null, status: status ?? null, caption: caption ?? null };
}

function draftBodyItem(item: SpecItem): DraftBodyItem {
  return { ...draftItem(item), subItems: item.subItems?.map(draftItem) ?? null };
}

/** One key snapshot as one line of draft JSON, without nulls and empty lists, for the guide. */
export function compactSnapshot(snapshot: SpecKeySnapshot): string {
  return JSON.stringify(draftSnapshot(snapshot), (_key, value: unknown) => {
    const isNone = value === null || value === '' || (Array.isArray(value) && value.length === 0);
    return isNone ? undefined : value;
  });
}
