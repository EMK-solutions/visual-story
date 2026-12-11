import { parseItem, parseLength, type OutlineItem } from './authoring-outline';

/**
 * The storyboard spec: the author-facing description of a story's key
 * snapshots (authoring step 2, replacing the outline). The model decides content
 * and structure (scenes, key snapshots, the pattern of each, its elements, looks
 * and lines); `compileStoryboardSpec` decides geometry and motion.
 *
 * ```
 * # AI Media Library
 * Style: informal · Length: 45 s
 *
 * ## Library overview
 * ### Key snapshot: intro
 * - pattern: intro
 * - main: AI Media Library (layers)
 * - size: hero
 * - say: Meet the AI Media Library.
 * ### Key snapshot: capabilities
 * - pattern: title-and-columns
 * - main: AI Media Library
 * - columns: Face detection (scan-face), Search (search) | Analysis (chart-bar), Data extraction (database)
 * - reveal: one by one
 * - say:
 *   - It spots faces in photos and videos.
 *   - …one line per item
 * ```
 *
 * A key snapshot whose items appear one by one has one `say` line per item:
 * the steps before the last are interim snapshots, derived by code.
 */

export type SpecItem = OutlineItem;
/**
 * How an item is drawn. `icon-label`: a card, icon left of the label (default).
 * `icon`: the icon in a coloured circle. `icon-top`: a big icon with the label
 * below, no card and no fill. `icon-top-circle`: the same with the icon in a
 * coloured circle. `icon-top-outline`: the same with a coloured ring round the
 * icon. `icon-bare`: the icon alone, no fill. `text`: the label as text.
 */
export type SpecLook = 'icon' | 'icon-label' | 'icon-label-left' | 'icon-top' | 'icon-top-circle' | 'icon-top-outline' | 'icon-bare' | 'text';
export type SpecSize = 'hero' | 'large' | 'normal' | 'small';
/** `typing`: an intro whose text is typed in, letter by letter, while its line is spoken. */
export type SpecReveal = 'together' | 'one-by-one' | 'typing';
export type SpecArrange = 'row' | 'column' | 'grid';

export const SPEC_LOOKS: readonly SpecLook[] = ['icon', 'icon-label', 'icon-label-left', 'icon-top', 'icon-top-circle', 'icon-top-outline', 'icon-bare', 'text'];
export const SPEC_SIZES: readonly SpecSize[] = ['hero', 'large', 'normal', 'small'];
export const SPEC_ARRANGES: readonly SpecArrange[] = ['row', 'column', 'grid'];

export interface SpecKeySnapshot {
  /** Short name of the key snapshot, for the author. */
  name?: string;
  /** A pattern from the catalogue (`PATTERNS`). */
  pattern: string;
  main?: SpecItem;
  items: SpecItem[];
  /** For patterns that place items in columns; `items` is then empty. */
  columns?: SpecItem[][];
  /** Look of the elements this snapshot introduces. */
  look?: SpecLook;
  size?: SpecSize;
  reveal?: SpecReveal;
  /** Draw lines from the main element to the items; each pattern has its own default. */
  lines?: boolean;
  arrange?: SpecArrange;
  /** One sentence per beat: one, or one per item when items appear one by one. */
  say: string[];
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
  issues: string[];
}

/** Reads the spec text. Only the syntax is checked here; `checkStoryboardSpec` checks the content. */
export function parseStoryboardSpec(text: string): SpecParseResult {
  const draft: Draft = { spec: { title: '', scenes: [] }, scene: null, snapshot: null, inSay: false, issues: [] };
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
    return;
  }
  draft.inSay = false;
  const body = /^[-*]\s+(.*)$/.exec(trimmed)?.[1];
  if (body === undefined) {
    draft.issues.push(`line ${lineNo}: expected a "- field: value" line`);
    return;
  }
  for (const part of body.split(/\s+·\s+/)) parseField(draft, draft.snapshot, part, lineNo);
}

function openSnapshot(draft: Draft, heading: string, lineNo: number): void {
  if (!draft.scene) {
    draft.issues.push(`line ${lineNo}: a key snapshot belongs to a "## scene"`);
    return;
  }
  const name = heading.replace(/^key snapshot\s*:?\s*/i, '').trim();
  draft.snapshot = { pattern: '', items: [], say: [], ...(name ? { name } : {}) };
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
  const match = /^([a-z]+)\s*:\s*(.*)$/i.exec(part.trim());
  const key = match?.[1]?.toLowerCase() ?? '';
  const value = (match?.[2] ?? '').trim();
  const bad = (allowed: readonly string[]) => draft.issues.push(`line ${lineNo}: ${key} "${value}" is not one of ${allowed.join(', ')}`);
  switch (key) {
    case 'pattern':
      snapshot.pattern = value.toLowerCase();
      return;
    case 'main':
      snapshot.main = parseItem(value);
      return;
    case 'items':
      snapshot.items.push(...splitItems(value).map(parseItem));
      return;
    case 'columns':
      snapshot.columns = value.split('|').map((column) => splitItems(column).map(parseItem));
      return;
    case 'look': {
      const look = SPEC_LOOKS.find((item) => item === value.toLowerCase().replace(/\s+/g, '-'));
      if (look) snapshot.look = look;
      else bad(SPEC_LOOKS);
      return;
    }
    case 'size': {
      const size = SPEC_SIZES.find((item) => item === value.toLowerCase());
      if (size) snapshot.size = size;
      else bad(SPEC_SIZES);
      return;
    }
    case 'reveal': {
      const reveal = value.toLowerCase().replace(/\s+/g, '-');
      if (reveal === 'together' || reveal === 'one-by-one' || reveal === 'typing') snapshot.reveal = reveal;
      else bad(['together', 'one by one']);
      return;
    }
    case 'lines': {
      const yes = /^(yes|true|on)$/i.test(value);
      if (yes || /^(no|none|false|off)$/i.test(value)) snapshot.lines = yes;
      else bad(['yes', 'no']);
      return;
    }
    case 'arrange': {
      const arrange = SPEC_ARRANGES.find((item) => item === value.toLowerCase());
      if (arrange) snapshot.arrange = arrange;
      else bad(SPEC_ARRANGES);
      return;
    }
    case 'say':
      draft.inSay = true;
      if (value) snapshot.say.push(value);
      return;
    default:
      draft.issues.push(`line ${lineNo}: unknown field "${key}"`);
  }
}

/** Split on commas that are outside parentheses. */
function splitItems(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of value) {
    if (char === '(') depth += 1;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else current += char;
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter((part) => part !== '');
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
  const options = [
    ...(snapshot.look ? [`look: ${snapshot.look}`] : []),
    ...(snapshot.size ? [`size: ${snapshot.size}`] : []),
    ...(snapshot.reveal ? [`reveal: ${snapshot.reveal.replace(/-/g, ' ')}`] : []),
    ...(snapshot.lines !== undefined ? [`lines: ${snapshot.lines ? 'yes' : 'no'}`] : []),
    ...(snapshot.arrange ? [`arrange: ${snapshot.arrange}`] : []),
  ];
  return [
    `### Key snapshot${snapshot.name ? `: ${snapshot.name}` : ''}`,
    `- pattern: ${snapshot.pattern}`,
    ...(snapshot.main ? [`- main: ${formatItem(snapshot.main)}`] : []),
    ...(snapshot.items.length > 0 ? [`- items: ${snapshot.items.map(formatItem).join(', ')}`] : []),
    ...(snapshot.columns ? [`- columns: ${snapshot.columns.map((column) => column.map(formatItem).join(', ')).join(' | ')}`] : []),
    ...(options.length > 0 ? [`- ${options.join(' · ')}`] : []),
    ...(snapshot.say.length === 1 ? [`- say: ${snapshot.say[0] ?? ''}`] : ['- say:', ...snapshot.say.map((line) => `  - ${line}`)]),
  ];
}

export function formatSpecItem(item: SpecItem): string {
  return formatItem(item);
}

function formatItem(item: SpecItem): string {
  const icon = item.icon?.startsWith('lucide:') ? item.icon.slice('lucide:'.length) : item.icon;
  const extras = [icon, item.tone].filter(Boolean);
  return extras.length > 0 ? `${item.label} (${extras.join(', ')})` : item.label;
}

/** Every item a key snapshot names: main, items and column items, in that order. */
export function snapshotItems(snapshot: SpecKeySnapshot): SpecItem[] {
  return [...(snapshot.main ? [snapshot.main] : []), ...snapshot.items, ...(snapshot.columns ?? []).flat()];
}

/** `1.2`: scene and key snapshot number, as the storyboard labels it. */
export function specLabel(sceneIndex: number, snapshotIndex: number): string {
  return `${sceneIndex + 1}.${snapshotIndex + 1}`;
}
