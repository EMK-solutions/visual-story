import { readRenamedField } from '../free/aliases';
import type { ResolvedPicture } from './picture';
import { readingOrder } from './roles';
import type { AreaRole, SnapshotArea } from './types';

/**
 * The fields of a free snapshot that meet its areas: `area` of `arrange` and `slots` entries as the name of an
 * area (D2), the `slots` of its `contents` handed to the slots helper, and `reveal: "one by one"` (D10).
 */

export const REVEAL_ONE_BY_ONE = 'one by one';
/** The ways of writing `"one by one"` that a picture with areas accepts. */
const ONE_BY_ONE_WORDS: readonly string[] = [REVEAL_ONE_BY_ONE, 'one-by-one'];
export const isOneByOne = (value: unknown): boolean => typeof value === 'string' && ONE_BY_ONE_WORDS.includes(value);
/** Spec v2's other `reveal` word: everything at once, that is no reveal. */
export const REVEAL_TOGETHER = 'together';

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const entries = (value: unknown): unknown[] => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
const changed = (before: readonly unknown[], after: readonly unknown[]): boolean => before.some((entry, index) => entry !== after[index]);

/** Entries whose `area` is a string get the box of the area it names; faults when it names none. */
function named(list: readonly unknown[], label: string, picture: ResolvedPicture | null, where: string, faults: string[]): unknown[] {
  return list.map((entry, index) => {
    if (!isRecord(entry) || typeof entry.area !== 'string') return entry;
    const at = `${where}: ${label} ${index + 1}`;
    if (picture === null) {
      faults.push(`${at}: "area" names "${entry.area}", but the picture has no areas; give { "x", "y", "width", "height" }.`);
      return entry;
    }
    const area = picture.areas.find((each) => each.name === entry.area);
    if (area === undefined) {
      faults.push(`${at}: "area" names "${entry.area}", which is no area of this picture.`);
      return entry;
    }
    return { ...entry, area: area.box };
  });
}

/** Ids the snapshot's `arrange` places that its `contents` place too. */
function placedTwice(arrange: readonly unknown[], picture: ResolvedPicture | null, where: string): string[] {
  if (picture === null) return [];
  const ids = arrange.flatMap((entry) => (isRecord(entry) && Array.isArray(entry.ids) ? entry.ids.filter((id): id is string => typeof id === 'string') : []));
  return [...new Set(ids)].flatMap((id) => {
    const leaf = picture.leafOf.get(id);
    return leaf === undefined ? [] : [`${where}: "${id}" is placed by "contents" (area "${leaf}") and by "arrange"; place it once.`];
  });
}

/** D2: `arrange` and `slots` entries whose `area` names an area get its box; the picture's contents slots are added to the snapshot's slots under the name the snapshot uses (`slots` or `fill`). */
export function withAreaFields(snapshot: Readonly<Record<string, unknown>>, picture: ResolvedPicture | null, where: string): { snapshot: Record<string, unknown>; faults: string[] } {
  const faults: string[] = [];
  const next: Json = { ...snapshot };
  const arrange = entries(snapshot.arrange);
  const arranged = named(arrange, 'arrange', picture, where, faults);
  if (changed(arrange, arranged)) next.arrange = arranged;
  faults.push(...placedTwice(arrange, picture, where));
  const slots = readRenamedField(snapshot, 'slots', where);
  const list = entries(slots.value);
  const written = named(list, slots.written, picture, where, faults);
  const added = picture?.slots ?? [];
  // Entries are rewritten only when an area is named or contents add slots: free answers v1 read as before.
  if (changed(list, written) || added.length > 0) next[slots.written] = [...written, ...added];
  return { snapshot: next, faults };
}

/** The roles whose leaves `"one by one"` reveals: what the picture is about, never its frame (header, nav, aside, footer). */
const REVEALED_ROLES: ReadonlySet<AreaRole> = new Set<AreaRole>(['main', 'section']);

/**
 * D10: one step per element the picture places that `before` did not, leaves in reading order. Only the
 * leaves of a `main` or a `section` reveal (P4.1b): what a header, nav, aside or footer holds is there at once.
 */
export function oneByOneSteps(picture: ResolvedPicture, before: ResolvedPicture | undefined): string[][] {
  return newLeavesIn(picture.stored, (id) => before?.leafOf.has(id) === true);
}

/** The steps from the areas of a picture as they are stored; `isThere`: the picture before it holds the element too. */
export function newLeavesIn(areas: readonly SnapshotArea[], isThere: (id: string) => boolean): string[][] {
  return readingOrder(areas)
    .filter((area) => REVEALED_ROLES.has(area.role))
    .flatMap((area) => area.ids ?? [])
    .filter((id) => !isThere(id))
    .map((id) => [id]);
}
