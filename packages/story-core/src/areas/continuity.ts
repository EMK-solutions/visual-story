import { idsOf } from './contents';
import type { AreaTree } from './parse';
import type { ResolvedPicture } from './picture';
import { ROLE_FACTS } from './roles';
import { isDiagramContents, isFreeContents, type AreaContents, type AreaShow } from './types';

/**
 * Keep or replace (D8): a leaf the next picture names but fills with nothing keeps what the picture before
 * held in it, when the leaf has the same name and role there and its role keeps (`header`, `nav`, `aside`,
 * `footer`). The entry is carried before placement, so kept elements follow the area when the grid changes.
 */

/** An entry without the ids the next picture places elsewhere; null when nothing is left to carry. A diagram is carried whole or not at all. */
export function without(entry: AreaContents, placed: ReadonlySet<string>): AreaContents | null {
  if (isDiagramContents(entry)) return idsOf(entry).some((id) => placed.has(id)) ? null : entry;
  if (isFreeContents(entry)) {
    const free = Object.fromEntries(Object.entries(entry.free).filter(([id]) => !placed.has(id)));
    return Object.keys(free).length === 0 ? null : { free };
  }
  const ids = entry.ids.filter((id) => !placed.has(id));
  return ids.length === 0 ? null : { ...entry, ids };
}

/** The entry the picture before held in a leaf of the same name and role, when that role keeps. */
function carried(name: string, role: string, before: ResolvedPicture): AreaContents | undefined {
  const area = before.areas.find((each) => each.name === name && each.isLeaf);
  if (area === undefined || area.role !== role || !ROLE_FACTS[area.role].keeps) return undefined;
  return before.contents[name];
}

/**
 * D8: contents and show of the leaves B leaves without contents, carried from the picture before when their role keeps.
 * `elsewhere`: ids B places outside its `contents` (its own `arrange` and `slots`); a carried entry drops them too.
 */
export function withKept(
  tree: AreaTree,
  contents: Readonly<Record<string, AreaContents>>,
  before: ResolvedPicture | undefined,
  elsewhere: ReadonlySet<string> = new Set(),
): { contents: Record<string, AreaContents>; show: Record<string, AreaShow>; kept: string[] } {
  const placed = new Set([...elsewhere, ...Object.values(contents).flatMap(idsOf)]);
  const next: Record<string, AreaContents> = { ...contents };
  const kept: string[] = [];
  for (const leaf of before === undefined ? [] : tree.leaves) {
    if (contents[leaf.name] !== undefined || before === undefined) continue;
    const entry = carried(leaf.name, leaf.role, before);
    const left = entry === undefined ? null : without(entry, placed);
    if (left === null) continue;
    next[leaf.name] = left;
    kept.push(leaf.name);
  }
  const keptShow = kept.flatMap((name): Array<[string, AreaShow]> => {
    const entry = before?.show[name];
    return name in tree.show || entry === undefined || entry === false ? [] : [[name, entry]];
  });
  const show = Object.fromEntries([...Object.entries(tree.show), ...keptShow].filter(([, entry]) => entry !== false));
  return { contents: next, show, kept };
}
