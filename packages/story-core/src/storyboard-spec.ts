import { parseLength } from './authoring-outline';
import { SPEC_FIELDS, findField } from './spec-fields';
import { separatorsIn } from './spec-items';
import { lineSegments } from './speech';
import type { ToneRole } from './types';
import type { GridCell, PlaceDirection, PlaceLayout, TitleLayout } from './verbs/place-types';

export { SPEC_LOOKS, SPEC_SIZES } from './spec-fields';
export { formatSpecItem } from './spec-items';

/**
 * The storyboard spec: the author-facing description of a story's key
 * snapshots (authoring step 2, replacing the outline). The model decides content
 * and structure (scenes, key snapshots, the layout of each, its elements, looks
 * and lines); `compileStoryboardSpec` decides geometry and motion.
 *
 * ```
 * # AI Media Library
 * Style: informal · Length: 45 s
 *
 * ## Library overview
 * ### Key snapshot: capabilities
 * - layout: columns
 * - title: AI Media Library
 * - columns: Face detection (scan-face), Search (search) | Analysis (chart-bar), Data extraction (database)
 * - widths: 50%, 50%
 * - others: leave · size: large · reveal: one by one
 * - say:
 *   - It spots faces in photos and videos.
 *   - …one line per new item
 *   + …the picture stays while this is said
 * ```
 *
 * A key snapshot is the whole picture: a title region and a body laid out by
 * `layout`. One whose items appear one by one has one `say` line per new item:
 * the steps before the last are interim snapshots, derived by code.
 *
 * The fields live in `spec-fields.ts`, the item syntax in `spec-items.ts`.
 * The layouts are described in `layouts/catalogue.ts`.
 */

/** How far an item is. */
export type SpecStatus = 'done' | 'in-progress' | 'todo' | 'blocked';

export interface SpecItem {
  label: string;
  /** `lucide:<name>`; a bare name in the text gets the prefix. */
  icon?: string;
  tone?: ToneRole;
  status?: SpecStatus;
  /** A smaller second line under the label: a role, a date, what a number counts. */
  caption?: string;
  /** What a `box` or `container` holds. One level deep. */
  subItems?: SpecItem[];
}

/** An item's named cell in a grid. */
export interface SpecCell {
  label: string;
  cell: GridCell;
}

/** How the body is laid out. */
export type SpecLayout = PlaceLayout;
/** Which way a `sequence` runs. */
export type SpecDirection = PlaceDirection;

/**
 * How an item is drawn. `icon-label`: a card, icon left of the label (default).
 * `icon`: the icon in a coloured circle. `icon-top`: a big icon with the label
 * below, no card and no fill. `icon-top-circle`: the same with the icon in a
 * coloured circle. `icon-top-outline`: the same with a coloured ring round the
 * icon. `icon-bare`: the icon alone, no fill. `text`: the label as text. `box`:
 * the label centred in a box. `container`: the label as the title of a box, with
 * its sub-items below. `stat`: the label is a number, large, with the caption below.
 */
export type SpecLook =
  | 'icon'
  | 'icon-label'
  | 'icon-top'
  | 'icon-top-circle'
  | 'icon-top-outline'
  | 'icon-bare'
  | 'text'
  | 'box'
  | 'container'
  | 'stat';
export type SpecSize = 'hero' | 'large' | 'normal' | 'small';
/** `typing`: a centred text that is typed in, letter by letter, while its line is spoken. */
export type SpecReveal = 'together' | 'one-by-one' | 'typing';
/** What happens to the elements on screen that a key snapshot does not list. */
export type SpecOthers = 'leave' | 'keep' | 'dim';
/** How the camera gets to a key snapshot: close to an element on screen, to empty space, or to the picture before the last of those two. */
export type SpecVia = { move: 'zoom'; into: string } | { move: 'move-on' } | { move: 'back' };

export interface SpecKeySnapshot {
  /** Short name of the key snapshot, for the author. */
  name?: string;
  /** Omitted: in place, the camera does not move. `layouts/via.ts` says what each one does. */
  via?: SpecVia;
  /** Omitted: `layoutOf` picks it from the content. */
  layout?: SpecLayout;
  /** A pattern of the first spec format. Only kept so the checker can name what replaces it. */
  pattern?: string;
  /** The title region. Omitted: none. */
  title?: SpecItem[];
  /** How a title with two or more items is laid out. Omitted: `row`. */
  titleLayout?: TitleLayout;
  /** The rail of a sidebar, the hub of a ring, the top of a tree, the middle of `sides`. */
  main?: SpecItem;
  mainLook?: SpecLook;
  /** The body items in reveal order. Empty when `columns` or `rows` hold them. */
  items: SpecItem[];
  /** The items of each column; of `sides`, what goes in and what comes out. */
  columns?: SpecItem[][];
  /** The items of each grid row. */
  rows?: SpecItem[][];
  /** One label per column, or per row of a grid with `rows`. They have no say line. */
  headers?: SpecItem[];
  gridColumns?: number;
  /** Percentages, one per column track (a row: per item). */
  widths?: number[];
  /** Percentages, one per row track (a column: per item). */
  heights?: number[];
  at?: SpecCell[];
  /** Omitted: `across`. */
  direction?: SpecDirection;
  /** A badge with its place in the list on every item. Omitted: no. */
  numbers?: boolean;
  /** Omitted: `leave`. */
  others?: SpecOthers;
  /** Look of the body items. */
  look?: SpecLook;
  size?: SpecSize;
  /** The label of one item, of `main` or of a title item that is drawn about 1.5 times as large as the others. */
  bigger?: string;
  reveal?: SpecReveal;
  /** Draw lines from the main element to the items; each layout has its own default. */
  lines?: boolean;
  /** One line per beat: one, or one per new item when items appear one by one. A line break starts a further segment, said while the picture stays. */
  say: string[];
}

/** From this many items on, a body without a `layout` is a grid instead of a row. */
const GRID_FROM = 5;

/**
 * The layout of a key snapshot: the one it names, else the one its content asks
 * for. Undefined when the content does not say: a `main` could be the rail of a
 * sidebar or the hub of a ring.
 */
export function layoutOf(snapshot: SpecKeySnapshot): SpecLayout | undefined {
  if (snapshot.layout) return snapshot.layout;
  if (snapshot.columns) return 'columns';
  if (snapshot.rows || snapshot.gridColumns || snapshot.at) return 'grid';
  if (snapshot.main || snapshot.items.length === 0) return undefined;
  if (snapshot.items.length === 1) return 'center';
  return snapshot.items.length < GRID_FROM ? 'row' : 'grid';
}

/** The `main` that comes before the body items. The one of `sides` is revealed between its inputs and outputs, so it is a body item (`bodyLists`). */
export function mainOf(snapshot: SpecKeySnapshot): SpecItem | undefined {
  return layoutOf(snapshot) === 'sides' ? undefined : snapshot.main;
}

/** The body items in reveal order, without `mainOf`. */
export function bodyItems(snapshot: SpecKeySnapshot): SpecItem[] {
  return bodyLists(snapshot).flat();
}

/** Every item the key snapshot writes, sub-items included, whether its layout reads it or not. */
export function everyItem({ title = [], main, items, columns = [], rows = [], headers = [] }: SpecKeySnapshot): SpecItem[] {
  return [...title, ...(main ? [main] : []), ...items, ...columns.flat(), ...rows.flat(), ...headers].flatMap((item) => [item, ...(item.subItems ?? [])]);
}

/** The body items as the layout reads them: one list per column or row, or a single list; for `sides` the inputs, `main` alone, then the outputs. A list the layout does not read counts only when there is no other. */
export function bodyLists(snapshot: SpecKeySnapshot): SpecItem[][] {
  const layout = layoutOf(snapshot);
  const readsColumns = layout === 'columns' || layout === 'compare' || layout === 'sides';
  const read = readsColumns ? snapshot.columns : layout === 'grid' ? snapshot.rows : undefined;
  const lists = read ?? (snapshot.items.length > 0 ? [snapshot.items] : (snapshot.columns ?? snapshot.rows ?? [snapshot.items]));
  if (layout !== 'sides' || !snapshot.main) return lists;
  return [...lists.slice(0, 1), [snapshot.main], ...lists.slice(1)];
}

export interface SpecScene {
  title: string;
  snapshots: SpecKeySnapshot[];
}

export interface StoryboardSpec {
  title: string;
  style?: string;
  lengthSeconds?: number;
  audience?: string;
  takeaway?: string;
  scenes: SpecScene[];
}

export type SpecParseResult = { ok: true; spec: StoryboardSpec } | { ok: false; issues: string[]; spec: StoryboardSpec };

interface Draft {
  spec: StoryboardSpec;
  scene: SpecScene | null;
  snapshot: SpecKeySnapshot | null;
  inSay: boolean;
  /** The open `say` field has a line already, which a `+` row can continue. */
  hasSayLine: boolean;
  issues: string[];
}

/** Reads the spec text. Only the syntax is checked here; `checkStoryboardSpec` checks the content. */
export function parseStoryboardSpec(text: string): SpecParseResult {
  const draft: Draft = { spec: { title: '', scenes: [] }, scene: null, snapshot: null, inSay: false, hasSayLine: false, issues: [] };
  text.split(/\r?\n/).forEach((line, index) => parseLine(draft, line.trimEnd(), index + 1));
  if (!draft.spec.title) draft.issues.push('The spec needs a "# title" line');
  return draft.issues.length > 0 ? { ok: false, issues: draft.issues, spec: draft.spec } : { ok: true, spec: draft.spec };
}

function parseLine(draft: Draft, line: string, lineNo: number): void {
  const trimmed = line.trim();
  if (trimmed === '') return;
  if (trimmed.startsWith('### ')) return openSnapshot(draft, trimmed.slice(4), lineNo);
  if (trimmed.startsWith('## ')) {
    draft.scene = { title: trimmed.slice(3).trim().replace(/^scene\s*\d*\s*[—:-]\s*/i, ''), snapshots: [] };
    draft.spec.scenes.push(draft.scene);
    draft.snapshot = null;
    draft.inSay = false;
    return;
  }
  if (trimmed.startsWith('# ')) {
    if (draft.spec.title) draft.issues.push(`line ${lineNo}: only one "# title" is allowed`);
    draft.spec.title = trimmed.slice(2).trim();
    return;
  }
  if (!draft.scene) return parseHeader(draft, trimmed, lineNo);
  if (!draft.snapshot) {
    draft.issues.push(`line ${lineNo}: start a key snapshot with "### Key snapshot: <name>" before its fields`);
    return;
  }
  if (draft.inSay && /^\s+[-*]\s/.test(line)) {
    draft.snapshot.say.push(trimmed.replace(/^[-*]\s+/, '').trim());
    draft.hasSayLine = true;
    return;
  }
  if (/^\+(\s|$)/.test(trimmed)) return continueLine(draft, draft.snapshot, trimmed.slice(1).trim(), lineNo);
  draft.inSay = false;
  const body = /^[-*]\s+(.*)$/.exec(trimmed)?.[1];
  if (body === undefined) {
    draft.issues.push(`line ${lineNo}: expected a "- field: value" line`);
    return;
  }
  for (const part of fieldParts(body)) parseField(draft, draft.snapshot, part, lineNo);
}

/** A `+` row: the line before it goes on with a further segment, said while the picture stays. */
function continueLine(draft: Draft, snapshot: SpecKeySnapshot, words: string, lineNo: number): void {
  if (!draft.inSay) draft.issues.push(`line ${lineNo}: "+" belongs under "say:"`);
  else if (!draft.hasSayLine) draft.issues.push(`line ${lineNo}: "+" goes on with the say line before it, and there is none; start with "- "`);
  else if (!words) draft.issues.push(`line ${lineNo}: "+" needs the words that are said while the picture stays`);
  else snapshot.say = [...snapshot.say.slice(0, -1), `${snapshot.say.at(-1) ?? ''}\n${words}`];
}

/** The fields of one line, split at ` · ` outside quotes. A `say` field takes the rest of the line as it is. */
function fieldParts(body: string): string[] {
  const cuts = [...separatorsIn(body, '·'), body.length];
  const starts = [0, ...cuts.slice(0, -1).map((cut) => cut + 1)];
  const say = starts.findIndex((start) => /^\s*say\s*:/i.test(body.slice(start)));
  const parts = starts.map((start, index) => body.slice(start, cuts[index]));
  return say < 0 ? parts : [...parts.slice(0, say), body.slice(starts[say])];
}

function openSnapshot(draft: Draft, heading: string, lineNo: number): void {
  if (!draft.scene) {
    draft.issues.push(`line ${lineNo}: a key snapshot belongs to a "## scene"`);
    return;
  }
  const name = heading.replace(/^key snapshot\s*:?\s*/i, '').trim();
  draft.snapshot = { items: [], say: [], ...(name ? { name } : {}) };
  draft.scene.snapshots.push(draft.snapshot);
  draft.inSay = false;
}

/** `Style: … · Length: … · Audience: … · Takeaway: …`, on one line or several. */
function parseHeader(draft: Draft, line: string, lineNo: number): void {
  for (const part of line.split(/\s+·\s+/)) {
    const match = /^([A-Za-z]+)\s*:\s*(.+)$/.exec(part.trim());
    const key = match?.[1]?.toLowerCase();
    const value = match?.[2]?.trim() ?? '';
    if (key === 'style') draft.spec.style = value;
    else if (key === 'audience') draft.spec.audience = value;
    else if (key === 'takeaway') draft.spec.takeaway = value;
    else if (key === 'length') {
      const seconds = parseLength(value);
      if (seconds == null) draft.issues.push(`line ${lineNo}: length "${value}" is not like "45 s" or "2 min"`);
      else draft.spec.lengthSeconds = seconds;
    } else draft.issues.push(`line ${lineNo}: expected "Style:", "Length:", "Audience:" or "Takeaway:" before the first "## scene"`);
  }
}

function parseField(draft: Draft, snapshot: SpecKeySnapshot, part: string, lineNo: number): void {
  const match = /^([a-z][a-z-]*)\s*:\s*(.*)$/i.exec(part.trim());
  const name = match?.[1] ?? '';
  const value = (match?.[2] ?? '').trim();
  if (name.toLowerCase() === 'say') {
    draft.inSay = true;
    draft.hasSayLine = value !== '';
    if (value) snapshot.say.push(value);
    return;
  }
  const field = findField(name);
  if (!field) {
    draft.issues.push(`line ${lineNo}: unknown field "${name || part.trim()}"`);
    return;
  }
  const result = field.read(value);
  if ('issue' in result) draft.issues.push(`line ${lineNo}: ${field.text} ${result.issue}`);
  // Items on several lines add up; any other field counts as it was last given.
  else if (field.key === 'items') snapshot.items.push(...(result.value as SpecItem[]));
  else if (result.value !== undefined) Object.assign(snapshot, { [field.key]: result.value });
}

/** The spec as the text `parseStoryboardSpec` reads. `parseStoryboardSpec(formatStoryboardSpec(s))` gives back `s`. */
export function formatStoryboardSpec(spec: StoryboardSpec): string {
  const meta = [
    ...(spec.style ? [`Style: ${spec.style}`] : []),
    ...(spec.lengthSeconds ? [`Length: ${Math.round(spec.lengthSeconds)} s`] : []),
    ...(spec.audience ? [`Audience: ${spec.audience}`] : []),
  ];
  const head = [`# ${spec.title}`, ...(meta.length > 0 ? [meta.join(' · ')] : []), ...(spec.takeaway ? [`Takeaway: ${spec.takeaway}`] : [])];
  const scenes = spec.scenes.flatMap((scene) => ['', `## ${scene.title}`, ...scene.snapshots.flatMap(formatSnapshot)]);
  return [...head, ...scenes].join('\n').concat('\n');
}

function formatSnapshot(snapshot: SpecKeySnapshot): string[] {
  const given = SPEC_FIELDS.filter(({ key }) => {
    const value = snapshot[key];
    return value !== undefined && !(Array.isArray(value) && value.length === 0);
  });
  const written = (ownLine: boolean): string[] =>
    given.filter((field) => field.ownLine === ownLine).map((field) => `${field.text}: ${field.write(snapshot[field.key])}`);
  const shared = written(false);
  const said = snapshot.say.map(lineSegments);
  return [
    `### Key snapshot${snapshot.name ? `: ${snapshot.name}` : ''}`,
    ...written(true).map((line) => `- ${line}`),
    ...(shared.length > 0 ? [`- ${shared.join(' · ')}`] : []),
    ...(said.length === 1 && said[0]?.length === 1 ? [`- say: ${said[0][0] ?? ''}`] : ['- say:', ...said.flatMap(([first = '', ...more]) => [`  - ${first}`, ...more.map((segment) => `  + ${segment}`)])]),
  ];
}

/** `1.2`: scene and key snapshot number, as the storyboard labels it. */
export function specLabel(sceneIndex: number, snapshotIndex: number): string {
  return `${sceneIndex + 1}.${snapshotIndex + 1}`;
}
