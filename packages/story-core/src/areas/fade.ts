import type { ElementState } from '../types';
import type { ResolvedPicture } from './picture';
import type { AreaRole } from './types';

/**
 * `dim` and `lit` (F6): a picture fades some of its elements. `dim: { ids }` fades the named ones,
 * `dim: { keep }` every seen element of the `main` and `section` leaves but the named ones, `lit: "<id>"`
 * the other entries of the `nav` or `aside` leaf that holds the id. Per picture, never carried.
 */

/** The opacity of a faded element: what story 11 wrote by hand, above the 0.5 at which the checks count an element as seen. */
export const FADED_OPACITY = 0.55;

export type DimSpec = { ids: string[] } | { keep: string[] };

type Json = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isIdList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every((id) => typeof id === 'string' && id.length > 0);

const DIMMED_ROLES: readonly AreaRole[] = ['main', 'section'];
const LIT_ROLES: readonly AreaRole[] = ['nav', 'aside'];

/** A picture's `dim`: an object with exactly one of `ids` and `keep`, a non-empty list of known ids. Undefined reads as none. */
export function readDim(value: unknown, where: string, known: ReadonlySet<string>): { dim: DimSpec | null; faults: string[] } {
  if (value === undefined) return { dim: null, faults: [] };
  const keys = isRecord(value) ? Object.keys(value) : [];
  const key = keys.length === 1 && (keys[0] === 'ids' || keys[0] === 'keep') ? keys[0] : undefined;
  const ids = key !== undefined && isRecord(value) ? value[key] : undefined;
  if (key === undefined || !isIdList(ids)) return { dim: null, faults: [`${where}: "dim" is { "ids": [ … ] } or { "keep": [ … ] }.`] };
  const unknown = ids.filter((id) => !known.has(id));
  if (unknown.length > 0) return { dim: null, faults: [`${where}: dim names elements that do not exist: ${unknown.join(', ')}.`] };
  return { dim: key === 'ids' ? { ids } : { keep: ids }, faults: [] };
}

/** A picture's `lit`: one known element id. Undefined reads as none. */
export function readLit(value: unknown, where: string, known: ReadonlySet<string>): { lit: string | null; faults: string[] } {
  if (value === undefined) return { lit: null, faults: [] };
  if (typeof value !== 'string' || value.length === 0) return { lit: null, faults: [`${where}: "lit" names one element.`] };
  if (!known.has(value)) return { lit: null, faults: [`${where}: lit "${value}" is not in a nav or aside area of this picture.`] };
  return { lit: value, faults: [] };
}

/**
 * An opacity the picture writes as a field of its own (beside no box, or a partial one) wins over the fade. A state
 * written in full (a picture without areas, or a box written by hand, D3) is the element's own state: it fades to
 * `min(opacity, FADED_OPACITY)` like a computed one.
 */
const isOverride = (state: Partial<ElementState> | null | undefined): boolean =>
  state?.opacity !== undefined && !['x', 'y', 'width', 'height'].every((key) => typeof state[key as keyof ElementState] === 'number');

const roleOfLeaf = (picture: ResolvedPicture, leaf: string | undefined): AreaRole | undefined =>
  leaf === undefined ? undefined : picture.areas.find((area) => area.name === leaf)?.role;

/** The ids `dim` fades in the picture, or the fault of a `keep` without areas. */
function dimmedIds(dim: DimSpec, picture: ResolvedPicture | null, where: string): { ids: string[]; faults: string[] } {
  if ('ids' in dim) return { ids: dim.ids, faults: [] };
  if (picture === null) return { ids: [], faults: [`${where}: dim "keep" needs areas; name the elements to fade with "ids".`] };
  const keep = new Set(dim.keep);
  const ids = [...picture.leafOf].filter(([id, leaf]) => !keep.has(id) && DIMMED_ROLES.includes(roleOfLeaf(picture, leaf) as AreaRole)).map(([id]) => id);
  return { ids, faults: [] };
}

/** The other ids of the nav or aside leaf that holds `lit`, or the fault when no such leaf holds it. */
function unlitIds(lit: string, picture: ResolvedPicture | null, where: string): { ids: string[]; faults: string[] } {
  const leaf = picture?.leafOf.get(lit);
  const role = picture === null ? undefined : roleOfLeaf(picture, leaf);
  if (picture === null || !LIT_ROLES.includes(role as AreaRole)) return { ids: [], faults: [`${where}: lit "${lit}" is not in a nav or aside area of this picture.`] };
  return { ids: [...picture.leafOf].filter(([id, each]) => each === leaf && id !== lit).map(([id]) => id), faults: [] };
}

/**
 * The states of one picture (or of a step of it) with `dim` and `lit` applied (F6). `written`: the snapshot's own `states`
 * (an `opacity` written there wins); `picture`: its areas, null without areas.
 */
export function fadedStates(
  states: Readonly<Record<string, ElementState>>,
  input: { dim: DimSpec | null; lit: string | null; written: Readonly<Record<string, ElementState>>; picture: ResolvedPicture | null; where: string },
): { states: Record<string, ElementState>; faults: string[] } {
  const { dim, lit, written, picture, where } = input;
  const dimmed = dim === null ? { ids: [], faults: [] } : dimmedIds(dim, picture, where);
  const unlit = lit === null ? { ids: [], faults: [] } : unlitIds(lit, picture, where);
  const faded = new Set([...dimmed.ids, ...unlit.ids]);
  // A diagram line whose two ends are faded is faded too.
  for (const [id, line] of Object.entries(picture?.drawn.lines ?? {})) if (faded.has(line.fromId) && faded.has(line.toId)) faded.add(id);
  const next: Record<string, ElementState> = { ...states };
  for (const id of faded) {
    const state = next[id];
    // A state that is not an object is left as written: the project's validation reports it.
    if (!isRecord(state) || isOverride(written[id])) continue;
    // A state written without its opacity is fully seen (it would fade to NaN otherwise).
    const opacity = typeof state.opacity === 'number' ? state.opacity : 1;
    next[id] = { ...state, opacity: Math.min(opacity, FADED_OPACITY) };
  }
  return { states: next, faults: [...dimmed.faults, ...unlit.faults] };
}
