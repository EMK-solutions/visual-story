import type { Element } from '../types';
import type { AreaTree } from './parse';
import { isDiagramContents, isFreeContents, type AreaContents } from './types';

/**
 * The title morph (F10): a picture's `texts` changes the words of a text in a `header` leaf. An element's words
 * are part of the element, so each new wording is a version of it (`<id>--text-2`, `--text-3`, …; the element
 * itself for its own words), placed where the element was; the move crossfades the two in place.
 */

type Json = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The suffix of a version's id (D12 naming). */
export const TEXT_VERSION_MARK = '--text-';

export const textVersionId = (id: string, version: number): string => (version === 1 ? id : `${id}${TEXT_VERSION_MARK}${version}`);

/** Every version the answer's `texts` fields ask for: the new elements, and per snapshot the version of each text it names. */
export interface TextVersions {
  elements: Element[];
  bySnapshot: ReadonlyMap<string, Readonly<Record<string, string>>>;
  faults: string[];
}

/** The faults of one `texts` field, or its entries. */
function readTexts(value: unknown, where: string, byId: ReadonlyMap<string, Element>): { entries: Array<[string, string]>; faults: string[] } {
  if (!isRecord(value) || Object.values(value).some((words) => typeof words !== 'string' || words.trim() === '')) {
    return { entries: [], faults: [`${where}: "texts" is { "<text id>": "<words>" }.`] };
  }
  const entries = Object.entries(value as Record<string, string>);
  const unknown = entries.map(([id]) => id).filter((id) => !byId.has(id));
  if (unknown.length > 0) return { entries: [], faults: [`${where}: texts names elements that do not exist: ${unknown.join(', ')}.`] };
  const faults = entries.flatMap(([id]) => {
    const kind = byId.get(id)?.content.kind;
    return kind === 'text' ? [] : [`${where}: texts "${id}" is a ${String(kind)}; only a text's words change.`];
  });
  return { entries: faults.length > 0 ? [] : entries, faults };
}

/**
 * Versions are numbered per element in the written order of the snapshots: its own words are version 1, each new
 * wording the next number, the same wording its version again. A version is the element with its id and words changed.
 */
export function textVersions(snapshots: readonly Json[], elements: readonly Element[]): TextVersions {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const wordings = new Map<string, string[]>();
  const bySnapshot = new Map<string, Record<string, string>>();
  const faults: string[] = [];
  for (const snapshot of snapshots) {
    if (snapshot.texts === undefined) continue;
    const read = readTexts(snapshot.texts, `Snapshot "${String(snapshot.id)}"`, byId);
    faults.push(...read.faults);
    const versions: Record<string, string> = {};
    for (const [id, words] of read.entries) {
      const content = byId.get(id)?.content;
      const known = wordings.get(id) ?? [content?.kind === 'text' ? content.text : ''];
      const index = known.indexOf(words);
      const next = index === -1 ? [...known, words] : known;
      wordings.set(id, next);
      versions[id] = textVersionId(id, (index === -1 ? next.length - 1 : index) + 1);
    }
    if (read.entries.length > 0) bySnapshot.set(String(snapshot.id), versions);
  }
  const added = [...wordings].flatMap(([id, words]) => {
    const element = byId.get(id);
    if (element === undefined || element.content.kind !== 'text') return [];
    const { content } = element;
    // A version gets no link to a template of its own (TT P3, rule 6 of the link).
    const { template: _template, ...own } = element;
    return words.slice(1).map((text, index): Element => ({ ...own, id: textVersionId(id, index + 2), content: { ...content, text } }));
  });
  // As D12: an id the engine gives a version must not be the answer's own.
  const reserved = added.filter((version) => byId.has(version.id)).map((version) => `"${version.id}" is a name the engine uses for the new words of "${version.id.slice(0, version.id.lastIndexOf(TEXT_VERSION_MARK))}" (texts); rename the element.`);
  if (reserved.length > 0) return { elements: [], bySnapshot: new Map(), faults: [...faults, ...reserved] };
  return { elements: added, bySnapshot, faults };
}

/** The id a numbered wording was made from (`title` for `title--text-2`); null for an id without such a number. By the id alone: a panel's own child `text-2` looks the same. */
export function textVersionBase(id: string): string | null {
  const at = id.lastIndexOf(TEXT_VERSION_MARK);
  return at > 0 && /^\d+$/.test(id.slice(at + TEXT_VERSION_MARK.length)) ? id.slice(0, at) : null;
}

/** Whether `id` is the text `base` or one of its versions. */
export const isVersionOf = (id: string, base: string): boolean =>
  id === base || (id.startsWith(`${base}${TEXT_VERSION_MARK}`) && /^\d+$/.test(id.slice(base.length + TEXT_VERSION_MARK.length)));

/** The entry with every id that is a version of a text named in `versions` replaced by this picture's version. */
function renamed(entry: AreaContents, versions: Readonly<Record<string, string>>): { entry: AreaContents; held: string[] } {
  const held: string[] = [];
  const rename = (id: string): string => {
    const base = Object.keys(versions).find((each) => isVersionOf(id, each));
    if (base === undefined) return id;
    held.push(base);
    return versions[base] ?? id;
  };
  if (isDiagramContents(entry)) return { entry, held };
  if (isFreeContents(entry)) return { entry: { free: Object.fromEntries(Object.entries(entry.free).map(([id, box]) => [rename(id), box])) }, held };
  return { entry: { ...entry, ids: entry.ids.map(rename) }, held };
}

/** The contents with every header id that is the text or one of its versions replaced by this picture's version. */
export function withTextVersions(
  contents: Readonly<Record<string, AreaContents>>,
  tree: AreaTree,
  versions: Readonly<Record<string, string>>,
  where: string,
): { contents: Record<string, AreaContents>; faults: string[] } {
  const next: Record<string, AreaContents> = { ...contents };
  const held = new Set<string>();
  for (const leaf of tree.leaves.filter((each) => each.role === 'header')) {
    const entry = contents[leaf.name];
    if (entry === undefined) continue;
    const one = renamed(entry, versions);
    next[leaf.name] = one.entry;
    one.held.forEach((base) => held.add(base));
  }
  const faults = Object.keys(versions).filter((id) => !held.has(id)).map((id) => `${where}: texts names "${id}", which no header area of the picture holds.`);
  return { contents: next, faults };
}
