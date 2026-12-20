/**
 * Variants of a free answer (TT P5, ADR-011 decision 4): looks of an element besides its own. A template or an element writes
 * each once, `"variants": { "active": { "look": { … }, "tone"?: … } }`; a snapshot picks one per element,
 * `"variants": { "<element or copy id>": "active" }`. They are read while the answer is assembled (`expandFreeScene`): the
 * faults of what is written, the variants of every expanded element, the look each picture picks. The project stores only the
 * picked looks, on the states of the pictures (`ElementState.look`), never the variants themselves.
 */

import { VARIANT_LOOK_FIELDS, VARIANT_NAME, stateLookOf } from '../look';
import { insideOf } from '../nesting';
import { TONE_ROLES, type Element, type ElementState, type ElementVariant, type StateLook } from '../types';
import { elementVariantSchema, variantLookSchema } from '../validate';
import { isVersionOf } from '../areas/texts';
import { closestField } from './fields';

type Json = Readonly<Record<string, unknown>>;
/** The variants of one element, by name. */
export type Variants = Readonly<Record<string, ElementVariant>>;

const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const quoted = (names: readonly string[]): string => names.map((name) => `"${name}"`).join(', ');
const TONES: ReadonlySet<unknown> = new Set(TONE_ROLES);
const LOOK_FIELDS: ReadonlySet<string> = new Set(VARIANT_LOOK_FIELDS);
const VARIANT_KEYS: ReadonlySet<string> = new Set(['look', 'tone']);
const LINE_KINDS: ReadonlySet<unknown> = new Set(['connector', 'path']);
/** Whether a template's value holds a slot (`{{…}}`), which is judged after it is filled. */
const holdsSlot = (value: unknown): boolean => (JSON.stringify(value) ?? '').includes('{{');

/** Whether a record is an element: a string id and a content or a use. */
const isElementRecord = (value: Json): boolean => typeof value.id === 'string' && (value.content !== undefined || value.use !== undefined);
const childrenOf = (record: Json): Json[] => (isRecord(record.content) ? list(record.content.children).filter(isRecord) : []);
/** A record and every element record inside it (`content.children`), deep. */
const withInner = (record: Json): Json[] => [record, ...childrenOf(record).flatMap(withInner)];

const firstIssue = (error: { issues: ReadonlyArray<{ message: string }> }): string => error.issues[0]?.message ?? 'not valid';

/** Rules 5 to 8 of one variant's value, an object. */
function valueFaults(value: Json, name: string, at: string, inTemplate: boolean): string[] {
  const faults: string[] = [];
  const extra = Object.keys(value).filter((key) => !VARIANT_KEYS.has(key));
  if (extra.length > 0) faults.push(`${at}: variant "${name}": ${quoted(extra)} cannot change in a variant; a variant changes "look" and "tone" only.`);
  const { tone, look } = value;
  if (tone !== undefined && !TONES.has(tone) && !(inTemplate && typeof tone === 'string' && tone.includes('{{'))) {
    faults.push(`${at}: variant "${name}": tone "${String(tone)}" is not a tone; the tones are ${TONE_ROLES.join(', ')}.`);
  }
  if (look === undefined) return faults;
  if (!isRecord(look)) return [...faults, `${at}: variant "${name}": "look" must be an object.`];
  const unknown = Object.keys(look).filter((key) => !LOOK_FIELDS.has(key));
  if (unknown.length > 0) faults.push(`${at}: variant "${name}": look ${quoted(unknown)} cannot change in a variant; it changes "border", "fill", "corners" and "shadow".`);
  for (const field of VARIANT_LOOK_FIELDS) {
    const written = look[field];
    if (written === undefined || (inTemplate && holdsSlot(written))) continue;
    const parsed = variantLookSchema.shape[field].safeParse(written);
    if (!parsed.success) faults.push(`${at}: variant "${name}": look "${field}" is not valid (${firstIssue(parsed.error)}).`);
  }
  return faults;
}

/** The faults of the `variants` one record writes (rules 1 to 9). */
function recordFaults(record: Json, at: string, inTemplate: boolean): string[] {
  if (record.variants === undefined) return [];
  const { variants } = record;
  if (!isRecord(variants) || Object.keys(variants).length === 0) {
    return [`${at}: "variants" must be an object of named looks, as { "active": { "look": { "border": { "width": 8, "tone": "accent" } } } }.`];
  }
  if (isRecord(record.content) && LINE_KINDS.has(record.content.kind)) return [`${at}: a line has no variants; its look and tone are the same in every picture.`];
  return Object.entries(variants).flatMap(([name, value]) => {
    const faults = VARIANT_NAME.test(name) ? [] : [`${at}: variant name "${name}" must start with a letter and hold only letters, digits, - and _ (at most 40).`];
    if (!isRecord(value)) return [...faults, `${at}: variant "${name}" must be an object with "look" and "tone".`];
    return [...faults, ...valueFaults(value, name, at, inTemplate)];
  });
}

/** The faults of the `variants` a free scene writes, before its templates are expanded: on its elements and their children (deep) and on its templates and their children (deep). In a template, a value that holds a slot (`{{…}}`) is not judged here. */
export function variantDefinitionFaults(scene: Json): string[] {
  const elements = list(scene.elements)
    .filter(isRecord)
    .flatMap(withInner)
    .filter(isElementRecord)
    .flatMap((record) => recordFaults(record, `Element "${String(record.id)}"`, false));
  const templates = isRecord(scene.templates)
    ? Object.entries(scene.templates).flatMap(([name, template]) => {
        if (!isRecord(template)) return [];
        const inner = childrenOf(template).flatMap(withInner).filter(isElementRecord);
        return [
          ...recordFaults(template, `Template "${name}"`, true),
          ...inner.flatMap((record) => recordFaults(record, `Template "${name}", element "${String(record.id)}"`, true)),
        ];
      })
    : [];
  return [...elements, ...templates];
}

/** The variants of the expanded element records (`expandTemplates`' elements, deep through `content.children`), by element id, and the faults of variants that a slot's value made wrong. */
export function readVariants(records: readonly Json[]): { variants: ReadonlyMap<string, Variants>; faults: string[] } {
  const variants = new Map<string, Variants>();
  const faults: string[] = [];
  for (const record of records.flatMap(withInner)) {
    if (typeof record.id !== 'string' || !isRecord(record.variants)) continue;
    // A copy of a line template has no content before expansion, so rule 9 is judged here too.
    if (isRecord(record.content) && LINE_KINDS.has(record.content.kind)) {
      faults.push(`Element "${record.id}": a line has no variants; its look and tone are the same in every picture.`);
      continue;
    }
    const kept: Record<string, ElementVariant> = {};
    for (const [name, value] of Object.entries(record.variants)) {
      if (!VARIANT_NAME.test(name)) continue;
      const parsed = elementVariantSchema.safeParse(value);
      if (parsed.success) kept[name] = parsed.data as ElementVariant;
      else faults.push(`Element "${record.id}": variant "${name}" is not valid after its slots are filled (${firstIssue(parsed.error)}).`);
    }
    if (Object.keys(kept).length > 0) variants.set(record.id, kept);
  }
  return { variants, faults };
}

/** How many `parentId` steps lead from `id` up to `ancestor` (0 for itself); Infinity when it is not inside it. */
function stepsUp(byId: ReadonlyMap<string, Element>, id: string, ancestor: string): number {
  let current: string | undefined = id;
  for (let steps = 0; current !== undefined && steps <= byId.size; steps += 1) {
    if (current === ancestor) return steps;
    current = byId.get(current)?.parentId;
  }
  return Infinity;
}

/** What a snapshot's `variants` picks: a look for each element it reaches (`looks`), the ids it names (`named`), and its faults. `where`: `Snapshot "<id>"`. */
export function pickedLooks(
  picks: unknown,
  context: { variants: ReadonlyMap<string, Variants>; elements: readonly Element[]; where: string },
): { looks: ReadonlyMap<string, StateLook>; named: string[]; faults: string[] } {
  const { variants, elements, where } = context;
  const looks = new Map<string, StateLook>();
  if (picks === undefined) return { looks, named: [], faults: [] };
  if (!isRecord(picks)) return { looks, named: [], faults: [`${where}: "variants" must be an object of element ids and variant names, as { "call": "active" }.`] };
  const byId = new Map(elements.map((element) => [element.id, element]));
  const ids = elements.map((element) => element.id);
  const nearest = new Map<string, number>();
  const named: string[] = [];
  const faults: string[] = [];
  for (const [id, name] of Object.entries(picks)) {
    if (typeof name !== 'string') {
      faults.push(`${where}: variants: "${id}" must name a variant, as "active".`);
      continue;
    }
    if (!byId.has(id)) {
      const meant = closestField(id, ids);
      faults.push(meant === undefined ? `${where}: variants names "${id}", which is no element.` : `${where}: variants names "${id}", which is no element; did you mean "${meant}"?`);
      continue;
    }
    named.push(id);
    const inside = insideOf(elements, id);
    const members = [id, ...ids.filter((one) => inside.has(one))];
    const reached = members.filter((one) => variants.get(one)?.[name] !== undefined);
    if (reached.length === 0) {
      const names = [...new Set(members.flatMap((one) => Object.keys(variants.get(one) ?? {})))].sort();
      faults.push(names.length > 0 ? `${where}: variants: "${id}" has no variant "${name}"; its variants are ${names.join(', ')}.` : `${where}: variants: "${id}" has no variant "${name}"; it has no variants: write "variants" on it or on its template.`);
      continue;
    }
    for (const one of reached) {
      const steps = stepsUp(byId, one, id);
      if (steps >= (nearest.get(one) ?? Infinity)) continue;
      const variant = variants.get(one)?.[name];
      if (variant === undefined) continue;
      nearest.set(one, steps);
      looks.set(one, stateLookOf(name, variant));
    }
  }
  return { looks, named, faults };
}

/** A snapshot whose `states` write no `look` (the engine writes it from `variants`), and a fault for each state that wrote one. */
export function withoutWrittenLooks(snapshot: Json, where: string): { snapshot: Json; faults: string[] } {
  const { states } = snapshot;
  if (!isRecord(states)) return { snapshot, faults: [] };
  const written = Object.entries(states).filter(([, state]) => isRecord(state) && 'look' in state).map(([id]) => id);
  if (written.length === 0) return { snapshot, faults: [] };
  const faults = written.map((id) => `${where}: states: "${id}" writes "look"; a picture picks a look with "variants": { "${id}": "<variant>" }.`);
  const cleaned = Object.fromEntries(
    Object.entries(states).map(([id, state]) => {
      if (!isRecord(state) || !('look' in state)) return [id, state];
      const { look: _look, ...rest } = state;
      return [id, rest];
    }),
  );
  return { snapshot: { ...snapshot, states: cleaned }, faults };
}

/** A fault for each named id without a state in the picture's states (a text whose version shows, `texts`, is shown). */
export function unshownPicks(named: readonly string[], states: Readonly<Record<string, ElementState>>, where: string): string[] {
  const shown = Object.keys(states);
  return named.filter((id) => !shown.some((one) => isVersionOf(one, id))).map((id) => `${where}: variants names "${id}", which this picture does not show.`);
}

/** The states with the picked looks: a state whose id has a look, or is a version of a text that has one (`isVersionOf`), gets `look`; the others are unchanged. The same object when `looks` is empty. Never changes its input. */
export function withLooks(states: Record<string, ElementState>, looks: ReadonlyMap<string, StateLook>): Record<string, ElementState> {
  if (looks.size === 0) return states;
  const lookOf = (id: string): StateLook | undefined => looks.get(id) ?? [...looks].find(([base]) => isVersionOf(id, base))?.[1];
  return Object.fromEntries(
    Object.entries(states).map(([id, state]) => {
      const look = lookOf(id);
      return [id, look === undefined ? state : { ...state, look }];
    }),
  );
}
