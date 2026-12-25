import { withInner } from '../free/fields';
import { usableTransitions, withNewFramesPlaced, withPlayedMoves } from './merge-moves';
import { shownBeats } from './read';

/**
 * The changes of an update merged into the storyboard it started from (ADR-013): entries by id, the
 * maps by name, `remove` taken out, the snapshots put in the order of the beats. Says in words what
 * the merge itself cannot read; every other fault is left to the checks of a whole answer
 * (`readKeyFramesAnswer`, `assembleFreeStory`). Pure and deterministic.
 */

export interface MergedUpdate {
  /** The whole storyboard: the base with the changes in it, without `remove`. Null when the changes are not one object. */
  answer: Record<string, unknown> | null;
  /** In words for the model. The answer is merged as far as it goes all the same. */
  faults: string[];
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
/** A field that is `null` or missing counts as left out. */
const isLeftOut = (value: unknown): boolean => value === undefined || value === null;

const REMOVABLE_FIELDS = ['snapshots', 'elements', 'keyVisuals', 'transitions'] as const;
type RemovableField = (typeof REMOVABLE_FIELDS)[number];
const LIST_FIELDS = ['elements', 'snapshots', 'keyVisuals', 'scenes', 'transitions'] as const;
type ListField = (typeof LIST_FIELDS)[number];
const MAP_FIELDS = ['templates', 'icons', 'palette'] as const;

const ENTRY_NAMES: Readonly<Record<ListField, string>> = { elements: 'Element', snapshots: 'Key frame', keyVisuals: 'Key visual', scenes: 'Scene', transitions: 'Transition' };

/** A storyboard has no transitions of its own: code makes its moves, so its lists leave them to `otherFields`. */
const isListed = (field: ListField, isDraft: boolean): boolean => isDraft || field !== 'transitions';
const isRemovable = (field: string, isDraft: boolean): field is RemovableField => REMOVABLE_FIELDS.some((name) => name === field && isListed(name, isDraft));

interface Entry {
  id: string;
  value: Json;
}

/** An entry with its id; null when it has none. */
function entryOf(value: unknown): Entry | null {
  return isRecord(value) && typeof value.id === 'string' && value.id !== '' ? { id: value.id, value } : null;
}

/** The entries of a list that have an id. One of the base without an id was never read, and the model cannot name it. */
const entriesOf = (list: unknown): Entry[] => listOf(list).flatMap((value) => entryOf(value) ?? []);

interface SentList {
  /** One entry per id, the last one sent; null when the field is left out or no list. */
  entries: Entry[] | null;
  faults: string[];
}

/** The entries of one list of the changes. */
function readSentList(field: ListField, list: unknown): SentList {
  if (isLeftOut(list)) return { entries: null, faults: [] };
  if (!Array.isArray(list)) return { entries: null, faults: [`"${field}" is a list of entries, each complete with its "id".`] };
  const noId = list.flatMap((value: unknown, index) => (entryOf(value) === null ? [`Entry ${index + 1} of "${field}" has no "id".`] : []));
  const sent = entriesOf(list);
  const lastIndex = new Map(sent.map(({ id }, index) => [id, index]));
  const twice = new Set(sent.filter(({ id }, index) => lastIndex.get(id) !== index).map(({ id }) => id));
  return {
    entries: sent.filter(({ id }, index) => lastIndex.get(id) === index),
    faults: [...noId, ...[...twice].map((id) => `${ENTRY_NAMES[field]} "${id}" is sent twice: send one complete entry.`)],
  };
}

type RemovedIds = Readonly<Record<RemovableField, readonly string[]>>;
const NOTHING_REMOVED: RemovedIds = { snapshots: [], elements: [], keyVisuals: [], transitions: [] };
const removeShape = (isDraft: boolean): string => `"remove" is { "snapshots": [], "elements": [], "${isDraft ? 'transitions' : 'keyVisuals'}": [] }: lists of the ids to take out.`;

/** The ids of one list of `remove`, each once; null when it does not read. */
function idsToRemove(value: unknown): string[] | null {
  if (isLeftOut(value)) return [];
  if (!Array.isArray(value) || !value.every((id): id is string => typeof id === 'string')) return null;
  return [...new Set(value)];
}

/** The lists of `remove` that read, and the fault of its shape. */
function readRemove(remove: unknown, isDraft: boolean): { ids: RemovedIds; faults: string[] } {
  if (isLeftOut(remove)) return { ids: NOTHING_REMOVED, faults: [] };
  if (!isRecord(remove)) return { ids: NOTHING_REMOVED, faults: [removeShape(isDraft)] };
  const lists = Object.entries(remove).map(([field, value]) => ({ field, ids: idsToRemove(value) }));
  const hasFault = lists.some(({ field, ids }) => ids === null || (!isRemovable(field, isDraft) && ids.length > 0));
  const idsOf = (name: RemovableField): string[] => lists.find(({ field }) => field === name)?.ids ?? [];
  return {
    ids: { snapshots: idsOf('snapshots'), elements: idsOf('elements'), keyVisuals: idsOf('keyVisuals'), transitions: isDraft ? idsOf('transitions') : [] },
    faults: hasFault ? [removeShape(isDraft)] : [],
  };
}

/** Whether an id is a part written inside an entry (`content.children`, deep), such as a child of a panel. */
const isInnerPart = (id: string, entries: readonly Entry[]): boolean => entries.some(({ value }) => withInner(value).slice(1).some((part) => entryOf(part)?.id === id));

/** Why an id of `remove` takes nothing out; null when it does. */
function removeFault(field: RemovableField, id: string, base: readonly Entry[], sent: readonly Entry[]): string | null {
  const name = ENTRY_NAMES[field];
  if (sent.some((entry) => entry.id === id)) return `${name} "${id}" is sent and also in "remove": do one of the two.`;
  if (base.some((entry) => entry.id === id)) return null;
  const hint = field === 'elements' && isInnerPart(id, base) ? ' Take it out of "remove": a part of a panel goes when you send the panel without it.' : '';
  return `"remove" names the ${name.toLowerCase()} "${id}", which is not in the storyboard you are updating.${hint}`;
}

/** The base's entries with the sent ones in their places (the first place when an id stands twice), then the new ones in the order sent. */
function mergeEntries(base: readonly Entry[], sent: readonly Entry[], removed: ReadonlySet<string>): Json[] {
  const sentById = new Map(sent.map((entry) => [entry.id, entry.value]));
  const baseIds = base.map(({ id }) => id);
  const kept = base.flatMap(({ id, value }, index) => {
    const replacement = sentById.get(id);
    if (replacement !== undefined) return baseIds.indexOf(id) === index ? [replacement] : [];
    return removed.has(id) ? [] : [value];
  });
  return [...kept, ...sent.filter(({ id }) => !baseIds.includes(id)).map(({ value }) => value)];
}

interface MergedFields {
  fields: Json;
  faults: string[];
}

/** The lists of entries, merged by id, with the ids of `remove` taken out. A list neither side has stays out. */
function mergeLists(base: Json, changes: Json, removedIds: RemovedIds, isDraft: boolean): MergedFields {
  const fields: Json = {};
  const faults: string[] = [];
  const removeFaults: string[] = [];
  for (const field of LIST_FIELDS) {
    if (!isListed(field, isDraft)) continue;
    const sent = readSentList(field, changes[field]);
    faults.push(...sent.faults);
    const baseEntries = entriesOf(base[field]);
    const sentEntries = sent.entries ?? [];
    const removed = isRemovable(field, isDraft) ? removedIds[field] : [];
    if (isRemovable(field, isDraft)) removeFaults.push(...removed.flatMap((id) => removeFault(field, id, baseEntries, sentEntries) ?? []));
    if (sent.entries !== null || Array.isArray(base[field])) fields[field] = mergeEntries(baseEntries, sentEntries, new Set(removed));
  }
  return { fields, faults: [...faults, ...removeFaults] };
}

/** Templates, icons and the palette, merged by name; what a name holds is judged by the checks. */
function mergeMaps(base: Json, changes: Json): MergedFields {
  const fields: Json = {};
  const faults: string[] = [];
  for (const field of MAP_FIELDS) {
    const sent = changes[field];
    if (isLeftOut(sent)) continue;
    if (isRecord(sent)) fields[field] = { ...(isRecord(base[field]) ? base[field] : {}), ...sent };
    else faults.push(`"${field}" is an object with one complete entry per name.`);
  }
  return { fields, faults };
}

const mergedFields = (isDraft: boolean): readonly string[] => [...LIST_FIELDS.filter((field) => isListed(field, isDraft)), ...MAP_FIELDS, 'remove'];

/** Every other field that is sent, such as `title`, as it is; the checks of a whole answer judge it. */
const otherFields = (changes: Json, merged: readonly string[]): Json => Object.fromEntries(Object.entries(changes).filter(([field, value]) => !merged.includes(field) && !isLeftOut(value)));

/** The snapshots in the order of the first beat that shows each; those no beat shows last, in their old order. */
export function inBeatOrder(answer: Json): Json {
  if (!Array.isArray(answer.snapshots)) return answer;
  const shown = shownBeats(answer).map((beat) => beat.snapshotId);
  const place = ({ id }: Entry): number => (shown.includes(id) ? shown.indexOf(id) : shown.length);
  const snapshots = entriesOf(answer.snapshots)
    .sort((a, b) => place(a) - place(b))
    .map(({ value }) => value);
  return { ...answer, snapshots };
}

export interface MergeOptions {
  /** An animated draft (ADR-022): `transitions` are merged by id and can be removed, and every move there is is written. */
  isDraft?: boolean;
}

/** `base`: a storyboard answer that assembled, without `notApplied`. `changes`: the update answer after `splitUpdateAnswer`. Pure; never changes its inputs. */
export function mergeUpdateAnswer(base: unknown, changes: unknown, { isDraft = false }: MergeOptions = {}): MergedUpdate {
  if (!isRecord(changes)) return { answer: null, faults: ['The answer is not one JSON object.'] };
  const baseFields = Object.fromEntries(Object.entries(isRecord(base) ? base : {}).filter(([field]) => field !== 'remove'));
  const remove = readRemove(changes.remove, isDraft);
  const maps = mergeMaps(baseFields, changes);
  const withChanges = (sent: Json) => {
    const lists = mergeLists(baseFields, sent, remove.ids, isDraft);
    return { faults: lists.faults, answer: { ...baseFields, ...otherFields(sent, mergedFields(isDraft)), ...lists.fields, ...maps.fields } };
  };
  if (!isDraft) {
    const { faults, answer } = withChanges(changes);
    return { answer: inBeatOrder(answer), faults: [...faults, ...maps.faults, ...remove.faults] };
  }
  // Which sent transitions can be played depends on the merged beats, so the changes are merged twice.
  const usable = usableTransitions(withChanges(changes).answer, changes.transitions);
  const { faults, answer } = withChanges({ ...changes, transitions: usable.sent });
  const placed = withPlayedMoves(baseFields, withNewFramesPlaced(baseFields, answer), usable.sent);
  return { answer: placed, faults: [...faults, ...maps.faults, ...remove.faults, ...usable.faults] };
}
