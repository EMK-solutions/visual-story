import { MAX_UNSURE_VALUES, type StoryboardApproval, type StoryboardDoc, type StoryboardEdit, type StoryboardNote, type StoryboardScene, type StoryboardSettings } from '@/lib/storyboard-doc';
import type { VersionTextEdits } from '@/lib/version-text-edits';

/**
 * Two writers on one storyboard: an open studio page, and anyone else (another page, a tool of a harness). A save says for
 * each part it changed what the part was before; a part that only one side changed is taken from that side, and one that
 * both changed is a conflict. The server merges a save with it, the page a document it takes over. Pure and client-safe.
 */

/** The parts of an edit by key; a part that is not there has no key. */
export type Parts = ReadonlyMap<string, unknown>;
/** The values before the page's change, of the parts it changed; null: there was none. */
export type SaveBase = Readonly<Record<string, unknown>>;
/** Per part what saves without a clear answer sent, the newest last; null: the part was not there. The server may hold any of them. */
export type Unsure = Readonly<Record<string, readonly unknown[]>>;
export const NONE_UNSURE: Unsure = {};

type Side = 'mine' | 'theirs';
/** Whose value a part in conflict gets: one side for all parts, or by its key. */
export type Prefer = Side | ((key: string) => Side);
type Setting = keyof StoryboardSettings;

const NAME = 'name';
/** The order of the scenes. */
const ORDER = 'scenes';
const TEXTS = 'texts:';
const settingKey = (setting: Setting): string => `settings.${setting}`;
const sceneKey = ({ id }: StoryboardScene): string => `scene:${id}`;
const noteKey = ({ id }: StoryboardNote): string => `note:${id}`;
const approvalKey = ({ versionId, frameId }: StoryboardApproval): string => `approval:${versionId}/${frameId}`;
const textsKey = ({ versionId }: VersionTextEdits): string => `${TEXTS}${versionId}`;

/** A record, so that a new setting cannot be forgotten here. */
const ALL_SETTINGS: Record<Setting, true> = { goal: true, style: true, pace: true, themeId: true, font: true, model: true, format: true };
const SETTINGS = Object.keys(ALL_SETTINGS) as Setting[];
/** The parts of the look, which is a variant's own or the shared one. */
export const LOOK_PARTS: readonly string[] = (['style', 'pace', 'themeId', 'font'] as const).map(settingKey);

export function partsOf(edit: StoryboardEdit): Parts {
  return new Map<string, unknown>([
    [NAME, edit.name],
    ...SETTINGS.map((setting): [string, unknown] => [settingKey(setting), edit.settings[setting]]),
    [ORDER, edit.scenes.map(({ id }) => id)],
    ...edit.scenes.map((scene): [string, unknown] => [sceneKey(scene), scene]),
    ...edit.notes.map((note): [string, unknown] => [noteKey(note), note]),
    ...edit.approvals.map((approval): [string, unknown] => [approvalKey(approval), true]),
    ...(edit.textEdits ?? []).map((edits): [string, unknown] => [textsKey(edits), edits.steps]),
  ]);
}

const fieldOf = (value: object, field: string): unknown => (Object.hasOwn(value, field) ? (value as Record<string, unknown>)[field] : undefined);

function isEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, index) => isEqual(item, b[index]));
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((field) => isEqual(fieldOf(a, field), fieldOf(b, field)));
}

/** Deep comparison: the order of keys does not count, and a missing field equals `undefined`. No part is null or `undefined`. Blanks at the ends of the name do not count: the server trims it while the person types. */
export function isSamePart(key: string, a: unknown, b: unknown): boolean {
  if (key === NAME && typeof a === 'string' && typeof b === 'string') return a.trim() === b.trim();
  return isEqual(a ?? null, b ?? null);
}

export function changedParts(before: Parts, now: Parts): string[] {
  return [...new Set([...before.keys(), ...now.keys()])].filter((key) => !isSamePart(key, before.get(key), now.get(key)));
}

const sideOf = (prefer: Prefer, key: string): Side => (typeof prefer === 'string' ? prefer : prefer(key));

const unsureOf = (unsure: Unsure, key: string): readonly unknown[] => (Object.hasOwn(unsure, key) ? (unsure[key] ?? []) : []);

/**
 * `base` of a save. A part that was changed back after a save without a clear answer is in it too: the server may hold what that save sent.
 * An edit without the field `textEdits` says nothing about them, so it does not take them off either.
 */
export function saveBase(before: Parts, edit: StoryboardEdit, unsure: Unsure = NONE_UNSURE): SaveBase {
  const now = partsOf(edit);
  const open = Object.keys(unsure).filter((key) => unsureOf(unsure, key).some((value) => !isSamePart(key, value, now.get(key))));
  const keys = [...new Set([...changedParts(before, now), ...open])].filter((key) => edit.textEdits !== undefined || !key.startsWith(TEXTS));
  return Object.fromEntries(keys.map((key) => [key, before.get(key) ?? null]));
}

/** The first value and the newest ones: when a connection breaks, the first save is the likeliest to have arrived. */
const capped = (values: unknown[]): unknown[] => (values.length > MAX_UNSURE_VALUES ? [values[0], ...values.slice(1 - MAX_UNSURE_VALUES)] : values);

/** After a save without a clear answer: what it sent may be on the server. */
export function afterLost(unsure: Unsure, sent: StoryboardEdit, sentBase: SaveBase): Unsure {
  const values = partsOf(sent);
  const added = Object.keys(sentBase).map((key): [string, unknown[]] => {
    const value = values.get(key) ?? null;
    const known = unsureOf(unsure, key);
    return [key, known.some((each) => isSamePart(key, each, value)) ? [...known] : capped([...known, value])];
  });
  return { ...unsure, ...Object.fromEntries(added) };
}

export interface MergedEdit {
  edit: StoryboardEdit;
  /** The keys of the parts that both sides changed. */
  conflicts: string[];
}

/** Whose value a part gets. `same`: both have it. */
type Take = (key: string, mine: unknown, theirs: unknown) => Side | 'same';

function takeBy(base: SaveBase, unsure: Unsure, prefer: Prefer, conflicts: string[]): Take {
  return (key, mine, theirs) => {
    if (isSamePart(key, mine, theirs)) return 'same';
    if (!Object.hasOwn(base, key)) return 'theirs';
    if ([base[key], ...unsureOf(unsure, key)].some((value) => isSamePart(key, value, theirs))) return 'mine';
    conflicts.push(key);
    return sideOf(prefer, key);
  };
}

/** The same array when nothing in it is another one, so that a page draws nothing anew. */
const kept = <T>(before: readonly T[], next: T[]): T[] => (before.length === next.length && next.every((item, index) => item === before[index]) ? (before as T[]) : next);

interface ListRule<T> {
  keyOf: (item: T) => string;
  valueOf: (item: T) => unknown;
  /** An item of the page that has no place on the server any more. */
  isGone?: (item: T) => boolean;
}

/** In the order of the server, what only the page has after it. */
function mergeList<T>(mine: readonly T[], theirs: readonly T[], { keyOf, valueOf, isGone = () => false }: ListRule<T>, take: Take): T[] {
  const own = new Map(mine.map((item) => [keyOf(item), item]));
  const known = new Set(theirs.map(keyOf));
  const both = theirs.flatMap((item): T[] => {
    const local = own.get(keyOf(item));
    const side = take(keyOf(item), local === undefined ? undefined : valueOf(local), valueOf(item));
    if (side === 'theirs' || local === undefined) return side === 'theirs' ? [item] : [];
    // The same value can still differ in what does not count, such as the time of an approval: then the server's stays.
    return [side === 'mine' || isEqual(local, item) ? local : item];
  });
  const added = mine.filter((item) => !known.has(keyOf(item)) && !isGone(item) && take(keyOf(item), valueOf(item), undefined) === 'mine');
  return kept(mine, [...both, ...added]);
}

const isIds = (value: unknown): value is string[] => Array.isArray(value) && value.every((id) => typeof id === 'string');

/** The order that both sides started from: the one of `base`, or the one of an unsure save when that is what the server went on from. */
function startOrder(base: SaveBase, unsure: Unsure, mine: readonly string[], theirs: readonly string[]): readonly string[] {
  const named = Object.hasOwn(base, ORDER) ? base[ORDER] : undefined;
  if (!isIds(named)) return mine;
  // A deleted scene never comes back by itself: an order that lacks one the server still has did not arrive.
  const arrived = unsureOf(unsure, ORDER).filter(isIds).filter((order) => theirs.every((id) => order.includes(id) || !named.includes(id)));
  const rank = (order: readonly string[]): number => {
    const shared = order.filter((id) => theirs.includes(id));
    return shared.length + (isEqual(shared, theirs.filter((id) => order.includes(id))) ? theirs.length + 1 : 0);
  };
  return arrived.reduceRight((best, order) => (rank(order) > rank(best) ? order : best), named);
}

/** The ids of `ids` in the merged order. Both sides may add and delete scenes; a conflict is only when both moved those that were there `before`. */
function mergeOrder(before: readonly string[], mine: readonly string[], theirs: readonly string[], ids: ReadonlySet<string>, prefer: Prefer, conflicts: string[]): string[] {
  const common = new Set(before.filter((id) => mine.includes(id) && theirs.includes(id)));
  const orderIn = (all: readonly string[]): string[] => all.filter((id) => common.has(id));
  const hasMoved = (all: readonly string[]): boolean => !isEqual(orderIn(all), orderIn(before));
  const isClash = hasMoved(mine) && hasMoved(theirs) && !isEqual(orderIn(mine), orderIn(theirs));
  if (isClash) conflicts.push(ORDER);
  const startsMine = hasMoved(mine) && (!hasMoved(theirs) || (isClash && sideOf(prefer, ORDER) === 'mine'));
  const [start, other] = startsMine ? [mine, theirs] : [theirs, mine];
  const order = start.filter((id) => ids.has(id));
  let previous = -1;
  for (const id of other.filter((each) => ids.has(each))) {
    if (!order.includes(id)) order.splice(previous + 1, 0, id);
    previous = order.indexOf(id);
  }
  return order;
}

function mergeScenes(base: SaveBase, unsure: Unsure, mine: StoryboardScene[], theirs: StoryboardScene[], prefer: Prefer, take: Take, conflicts: string[]): StoryboardScene[] {
  const scenes = new Map(mergeList(mine, theirs, { keyOf: sceneKey, valueOf: (scene) => scene }, take).map((scene) => [scene.id, scene]));
  const idsOf = (all: readonly StoryboardScene[]): string[] => all.map(({ id }) => id);
  const before = startOrder(base, unsure, idsOf(mine), idsOf(theirs));
  const order = mergeOrder(before, idsOf(mine), idsOf(theirs), new Set(scenes.keys()), prefer, conflicts);
  return kept(mine, order.flatMap((id) => scenes.get(id) ?? []));
}

function mergeSettings(mine: StoryboardSettings, theirs: StoryboardSettings, take: Take): StoryboardSettings {
  const own = SETTINGS.filter((setting) => take(settingKey(setting), mine[setting], theirs[setting]) !== 'theirs');
  return own.length === SETTINGS.length ? mine : { ...theirs, ...Object.fromEntries(own.map((setting) => [setting, mine[setting]])) };
}

/** The page's edit and the server's document as one edit. `unsure` counts for parts of `base` only. */
export function mergeEdits(base: SaveBase, mine: StoryboardEdit, theirs: StoryboardDoc, prefer: Prefer, unsure: Unsure = NONE_UNSURE): MergedEdit {
  const conflicts: string[] = [];
  const take = takeBy(base, unsure, prefer, conflicts);
  const versions = new Set(theirs.versions.map(({ id }) => id));
  const isGone = ({ versionId }: { versionId?: string }): boolean => versionId !== undefined && !versions.has(versionId);
  const nameOf = take(NAME, mine.name, theirs.name);
  const textEdits = mine.textEdits === undefined ? theirs.textEdits : mergeList(mine.textEdits, theirs.textEdits ?? [], { keyOf: textsKey, valueOf: ({ steps }) => steps, isGone }, take);
  const edit: StoryboardEdit = {
    name: (nameOf === 'same' ? sideOf(prefer, NAME) : nameOf) === 'mine' ? mine.name : theirs.name,
    settings: mergeSettings(mine.settings, theirs.settings, take),
    scenes: mergeScenes(base, unsure, mine.scenes, theirs.scenes, prefer, take, conflicts),
    notes: mergeList(mine.notes, theirs.notes, { keyOf: noteKey, valueOf: (note) => note, isGone }, take),
    approvals: mergeList(mine.approvals, theirs.approvals, { keyOf: approvalKey, valueOf: () => true, isGone }, take),
    ...(textEdits === undefined ? {} : { textEdits }),
  };
  return { edit, conflicts };
}

/** What a page shows, and what the server last had of it. */
export interface HeldEdit {
  edit: StoryboardEdit;
  base: Parts;
  unsure?: Unsure;
}

/**
 * The page after a document of the server came. A part in conflict that stays `mine` keeps the person's value and its old
 * base, so that the next save of it is refused and not taken for a change of what the server has now. One that becomes
 * `theirs` is no change of the page any more, and nothing is unsure in it.
 */
export function afterServer(held: HeldEdit, theirs: StoryboardDoc, prefer: Prefer = 'mine'): HeldEdit {
  const { unsure } = held;
  const { edit, conflicts } = mergeEdits(saveBase(held.base, held.edit, unsure), held.edit, theirs, prefer, unsure);
  const open = new Set(conflicts.filter((key) => sideOf(prefer, key) === 'mine'));
  const isGiven = (key: string): boolean => conflicts.includes(key) && !open.has(key);
  const base = [...partsOf(theirs)].filter(([key]) => !open.has(key));
  return {
    edit,
    base: new Map([...base, ...[...held.base].filter(([key]) => open.has(key))]),
    ...(unsure === undefined ? {} : { unsure: Object.fromEntries(Object.entries(unsure).filter(([key]) => !isGiven(key))) }),
  };
}

/** The base after a save was accepted: the parts it named have the values that were sent. */
export function afterSave(base: Parts, sent: StoryboardEdit, sentBase: SaveBase): Parts {
  const values = partsOf(sent);
  const next = new Map(base);
  for (const key of Object.keys(sentBase)) {
    if (values.has(key)) next.set(key, values.get(key));
    else next.delete(key);
  }
  return next;
}
