import { ESTIMATE_MEASURING } from '../measure';
import type { Measuring } from '../measure';
import type { Element } from '../types';
import { measureStat } from '../verbs/stat-size';

/**
 * G12: numbers side by side in one area have one type size. Stats that follow their box (`sizedBy: "box"`) and have no
 * `width` of their own are as wide as their own digits need, so a short number drew larger than a long one beside it.
 * The stats one `contents` entry places together take the natural width of the widest of them.
 */

type Json = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The arrangements that set elements side by side, in cells of one size. */
const SIDE_BY_SIDE = new Set(['row', 'column', 'grid', 'slots']);

/** The ids of each entry of a snapshot's `contents` that sets several elements side by side. */
function sideBySide(snapshot: Json): string[][] {
  const contents = isRecord(snapshot.contents) ? snapshot.contents : {};
  return Object.values(contents).flatMap((entry) => {
    if (!isRecord(entry) || !Array.isArray(entry.ids) || 'free' in entry || 'diagram' in entry) return [];
    const ids = entry.ids.filter((id): id is string => typeof id === 'string');
    const arrange = entry.arrange;
    const isTogether = arrange === undefined ? ids.length > 1 : typeof arrange === 'string' && SIDE_BY_SIDE.has(arrange);
    return isTogether ? [ids] : [];
  });
}

const isSharedStat = (element: Element): boolean => element.content.kind === 'stat' && element.content.sizedBy === 'box' && element.content.width === undefined;

/** Groups of ids joined when they share an id (union by a root per id). */
function groupsOf(lists: readonly string[][]): string[][] {
  const root = new Map<string, string>();
  const find = (id: string): string => {
    const parent = root.get(id) ?? id;
    if (parent === id) return id;
    const top = find(parent);
    root.set(id, top);
    return top;
  };
  for (const ids of lists) {
    for (const id of ids) if (!root.has(id)) root.set(id, id);
    const [first, ...rest] = ids;
    for (const id of rest) if (first !== undefined) root.set(find(id), find(first));
  }
  const groups = new Map<string, string[]>();
  for (const id of root.keys()) groups.set(find(id), [...(groups.get(find(id)) ?? []), id]);
  return [...groups.values()];
}

/** G12: the stats one entry places together (in any snapshot) with `content.width` set to the widest natural width of their group, measured with `measuring`. */
export function withSharedStatWidths(elements: readonly Element[], snapshots: readonly Json[], measuring: Measuring = ESTIMATE_MEASURING): Element[] {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const shared = (id: string): boolean => {
    const element = byId.get(id);
    return element !== undefined && isSharedStat(element);
  };
  const lists = snapshots.flatMap(sideBySide).map((ids) => ids.filter(shared)).filter((ids) => ids.length > 1);
  const widths = new Map<string, number>();
  for (const group of groupsOf(lists)) {
    const width = Math.max(...group.map((id) => {
      const content = byId.get(id)?.content;
      return content?.kind === 'stat' ? measureStat(content, measuring).size.width : 0;
    }));
    for (const id of group) widths.set(id, width);
  }
  if (widths.size === 0) return [...elements];
  return elements.map((element) => {
    const width = widths.get(element.id);
    return width === undefined || element.content.kind !== 'stat' ? element : { ...element, content: { ...element.content, width } };
  });
}
