/**
 * The fields a free answer may write on its snapshots, transitions, elements and staggers. A field the engine does not
 * read was dropped without a word; now it is a fault that says where it belongs (a field of spec v3 written one level
 * too high or too low) or which field was meant (a misspelling).
 */

import { TEXT_FITS } from '../types';

type Json = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Snapshot fields: the project's own, the helpers (with their old names), areas (spec v3), the presets, and the layout with a speaker (last: `closestField` takes the first match). `open` and `move` have faults of their own. */
export const SNAPSHOT_FIELDS = [
  'id', 'title', 'kind', 'parentSnapshotId', 'layout', 'states', 'camera',
  'arrange', 'reveal', 'build', 'slots', 'fill', 'open', 'move',
  'areas', 'contents', 'dim', 'lit', 'walkthrough', 'pin', 'texts', 'types', 'variants', 'staging',
] as const;
export const TRANSITION_FIELDS = ['id', 'fromSnapshotId', 'toSnapshotId', 'durationSeconds', 'ease', 'path', 'via', 'timing', 'stagger'] as const;
/** Element fields: the project's own and a template's `use` and `with`. */
export const ELEMENT_FIELDS = ['id', 'content', 'tone', 'look', 'parentId', 'anchor', 'fit', 'focusSnapshotId', 'use', 'with', 'variants'] as const;
export const STAGGER_FIELDS = ['groups', 'overlap', 'path'] as const;

/** Fields of `areas` (`areasSchema`). */
const AREAS_FIELDS = new Set(['template', 'columns', 'rows', 'gap', 'divider', 'margin', 'split', 'roles', 'show']);
/** Fields of an entry of `contents` that no snapshot has. */
const CONTENTS_FIELDS = new Set(['ids', 'diagram', 'lines', 'main', 'inputs', 'outputs', 'direction', 'free', 'align', 'fit', 'size', 'inset', 'offset', 'order', 'placeholders', 'placeholderTone', 'enter']);
const ON_A_TRANSITION: ReadonlySet<string> = new Set(TRANSITION_FIELDS.filter((field) => field !== 'id'));
const ON_A_SNAPSHOT: ReadonlySet<string> = new Set(SNAPSHOT_FIELDS.filter((field) => field !== 'id' && field !== 'title'));

/** Edits (insert, delete, change one letter) from one word to the other, letter case ignored. */
function distance(first: string, second: string): number {
  const [a, b] = [first.toLowerCase(), second.toLowerCase()];
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min((row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1, (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] ?? 0;
}

/** Most edits for a misspelling to count as one. */
const MOST_EDITS = 2;
/** Fewest letters of a shortened field (`cam` for `camera`). */
const LEAST_PREFIX = 3;

/** The known field a written one most likely means, or undefined: a field it shortens (`cam`), else one at most two edits away. */
export function closestField(written: string, known: readonly string[]): string | undefined {
  const lower = written.toLowerCase();
  const shortened = lower.length >= LEAST_PREFIX ? known.find((field) => field.toLowerCase().startsWith(lower)) : undefined;
  if (shortened !== undefined) return shortened;
  const ranked = known.map((field) => ({ field, edits: distance(written, field) })).sort((a, b) => a.edits - b.edits);
  const best = ranked[0];
  return best !== undefined && best.edits <= MOST_EDITS && best.edits < written.length ? best.field : undefined;
}

type Owner = 'snapshot' | 'transition' | 'element' | 'stagger';

/** Where a field of spec v3 belongs when it is written on the wrong object, or undefined. */
function belongs(owner: Owner, field: string): string | undefined {
  if (owner === 'snapshot' && AREAS_FIELDS.has(field)) return `"${field}" belongs inside "areas"`;
  if (owner === 'snapshot' && CONTENTS_FIELDS.has(field)) return `"${field}" belongs inside an entry of "contents"`;
  if (owner === 'element' && field === 'lineHeight') return '"lineHeight" belongs inside "content"';
  if (owner !== 'element' && field === 'anchor') return '"anchor" belongs on an element';
  if (owner !== 'transition' && ON_A_TRANSITION.has(field)) return `"${field}" belongs on a transition`;
  if (owner !== 'snapshot' && ON_A_SNAPSHOT.has(field)) return `"${field}" belongs on a snapshot`;
  return undefined;
}

function unknownFields(value: unknown, owner: Owner, known: readonly string[], at: string): string[] {
  if (!isRecord(value)) return [];
  return Object.keys(value)
    .filter((field) => !known.includes(field))
    .map((field) => {
      const place = belongs(owner, field);
      if (place !== undefined) return `${at}: ${place}.`;
      const meant = closestField(field, known);
      return meant === undefined ? `${at}: "${field}" is not a field of ${owner === 'element' ? 'an' : 'a'} ${owner}.` : `${at}: "${field}" is not a field of ${owner === 'element' ? 'an' : 'a'} ${owner}; did you mean "${meant}"?`;
    });
}

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const named = (kind: string, value: unknown, index: number): string => `${kind} "${isRecord(value) && typeof value.id === 'string' ? value.id : String(index + 1)}"`;

const TEXT_FIT_NAMES: ReadonlySet<unknown> = new Set(TEXT_FITS);
const misplacedFit = (element: unknown, at: string): string[] => (isRecord(element) && TEXT_FIT_NAMES.has(element.fit) ? [`${at}: "fit" belongs inside "content".`] : []);
const childrenOf = (element: unknown): unknown[] => (isRecord(element) && isRecord(element.content) ? list(element.content.children) : []);

/** An element and every element inside it (`content.children`), deep. */
export function withInner(element: unknown): unknown[] {
  return [element, ...childrenOf(element).flatMap(withInner)];
}
const idOf = (element: unknown): string => (isRecord(element) && typeof element.id === 'string' ? element.id : '?');

/** A text fit (`TEXT_FITS`) written on an element instead of its content (TT P3); the element's own `scale` and `reflow` stay allowed. */
function misplacedFitFaults(scene: Json): string[] {
  const elements = list(scene.elements).flatMap(withInner).flatMap((element) => misplacedFit(element, `Element "${idOf(element)}"`));
  const templates = isRecord(scene.templates)
    ? Object.entries(scene.templates).flatMap(([name, template]) => [
        ...misplacedFit(template, `Template "${name}"`),
        ...childrenOf(template).flatMap(withInner).flatMap((element) => misplacedFit(element, `Template "${name}", element "${idOf(element)}"`)),
      ])
    : [];
  return [...elements, ...templates];
}

/** The faults of fields a free scene writes that the engine does not read. */
export function unknownFieldFaults(scene: Json): string[] {
  const snapshots = list(scene.snapshots).flatMap((snapshot, index) => unknownFields(snapshot, 'snapshot', SNAPSHOT_FIELDS, named('Snapshot', snapshot, index)));
  const transitions = list(scene.transitions).flatMap((transition, index) => {
    const at = named('Transition', transition, index);
    const stagger = isRecord(transition) ? unknownFields(transition.stagger, 'stagger', STAGGER_FIELDS, `${at}: stagger`) : [];
    return [...unknownFields(transition, 'transition', TRANSITION_FIELDS, at), ...stagger];
  });
  const elements = list(scene.elements).flatMap((element, index) => unknownFields(element, 'element', ELEMENT_FIELDS, named('Element', element, index)));
  return [...elements, ...misplacedFitFaults(scene), ...snapshots, ...transitions];
}
