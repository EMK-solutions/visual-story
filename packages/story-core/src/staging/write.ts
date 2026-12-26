import { viaStops } from '../areas/anchor-fields';
import { CONTENT_STAGING, sameStaging, type Staging } from './types';

/**
 * The author's layouts written onto a free answer (ADR-015, RS P3): the model never decides where the speaker is, so
 * what it wrote is dropped and each snapshot takes the layout of the scene that shows it. Never changes the input.
 */

/** The layout of the segments `first` to `last`, both included, numbered as `s<n>`. Outside every range: `content`. */
export interface StagedRange {
  first: number;
  last: number;
  staging: Staging;
}

type Json = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const recordsOf = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);

/** What stays of a picture that the speaker fills: the rest would be covered, and must not cause faults. */
const SPEAKER_FIELDS: ReadonlySet<string> = new Set(['id', 'title', 'kind', 'parentSnapshotId', 'hint', 'staging']);

/** The layouts asked for, by snapshot id, each once. */
type Asked = Map<string, Staging[]>;

function ask(asked: Asked, id: string, stagings: readonly Staging[]): void {
  const known = asked.get(id) ?? [];
  const added = stagings.filter((staging, index) => ![...known, ...stagings.slice(0, index)].some((other) => sameStaging(other, staging)));
  asked.set(id, [...known, ...added]);
}

/** The layouts of the segments a beat speaks; an id that is not `s<n>` says nothing. */
function beatStagings({ speechSegmentId, moreSegmentIds }: Json, ranges: readonly StagedRange[]): Staging[] {
  const ids: unknown[] = [speechSegmentId, ...(Array.isArray(moreSegmentIds) ? moreSegmentIds : [])];
  return ids.flatMap((id) => {
    if (typeof id !== 'string' || !/^s\d+$/.test(id)) return [];
    const segment = Number(id.slice(1));
    return [ranges.find(({ first, last }) => first <= segment && segment <= last)?.staging ?? CONTENT_STAGING];
  });
}

/** What the beats ask of the snapshots they show. */
function shownStagings(answer: Json, ranges: readonly StagedRange[]): Asked {
  const asked: Asked = new Map();
  for (const beat of recordsOf(answer.scenes).flatMap((scene) => recordsOf(scene.beats))) {
    if (typeof beat.snapshotId === 'string') ask(asked, beat.snapshotId, beatStagings(beat, ranges));
  }
  return asked;
}

/** What the moves ask of the pictures they pass that no beat shows: the layout the move arrives at, or leaves when the speaker fills that one. */
function passedStagings(answer: Json, shown: Asked): Asked {
  const asked: Asked = new Map();
  const stagingOf = (id: unknown): Staging => (typeof id === 'string' ? shown.get(id)?.[0] : undefined) ?? CONTENT_STAGING;
  for (const { fromSnapshotId, toSnapshotId, via } of recordsOf(answer.transitions)) {
    const arrival = stagingOf(toSnapshotId);
    const staging = arrival.kind === 'speaker' ? stagingOf(fromSnapshotId) : arrival;
    for (const id of viaStops(via)) if (!shown.has(id)) ask(asked, id, [staging]);
  }
  return asked;
}

const shownFault = (id: string): string => `Snapshot "${id}" is shown in scenes with different layouts, so it cannot fit both. Give each scene a snapshot of its own.`;
const passedFault = (id: string): string => `Snapshot "${id}" is passed in moves to pictures with different layouts. Give each move a snapshot of its own.`;

const withoutStaging = (snapshot: Json): Json => Object.fromEntries(Object.entries(snapshot).filter(([field]) => field !== 'staging'));

/** The snapshot in this layout; the same object when it is so already. */
function staged(snapshot: Json, staging: Staging): Json {
  if (staging.kind === 'content') return 'staging' in snapshot ? withoutStaging(snapshot) : snapshot;
  const isSpeaker = staging.kind === 'speaker';
  const isWritten = JSON.stringify(snapshot.staging) === JSON.stringify(staging);
  if (isWritten && (!isSpeaker || Object.keys(snapshot).every((field) => SPEAKER_FIELDS.has(field)))) return snapshot;
  const kept = isSpeaker ? Object.fromEntries(Object.entries(snapshot).filter(([field]) => SPEAKER_FIELDS.has(field))) : snapshot;
  return { ...kept, staging: { ...staging } };
}

/** The answer with its snapshots changed; the same object when none is. */
function withSnapshots(answer: Json, snapshots: readonly unknown[], change: (snapshot: Json) => Json): Json {
  const changed = snapshots.map((snapshot) => (isRecord(snapshot) ? change(snapshot) : snapshot));
  return changed.every((snapshot, index) => snapshot === snapshots[index]) ? answer : { ...answer, snapshots: changed };
}

/**
 * The answer with the layout of each scene on its snapshots. A snapshot that two layouts ask for is a fault, and the
 * answer comes back as it was; malformed parts pass through, as the reader of the answer reports them. The same object
 * when nothing differs.
 */
export function withStagings(answer: unknown, ranges: readonly StagedRange[]): { answer: unknown; faults: string[] } {
  if (!isRecord(answer) || !Array.isArray(answer.snapshots)) return { answer, faults: [] };
  const snapshots: readonly unknown[] = answer.snapshots;
  const shown = shownStagings(answer, ranges);
  const passed = passedStagings(answer, shown);
  const ids = new Set(recordsOf(snapshots).flatMap(({ id }) => (typeof id === 'string' ? [id] : [])));
  const faults = [...ids].flatMap((id) => {
    if ((shown.get(id)?.length ?? 0) > 1) return [shownFault(id)];
    return (passed.get(id)?.length ?? 0) > 1 ? [passedFault(id)] : [];
  });
  if (faults.length > 0) return { answer, faults };
  const stagingOf = (id: unknown): Staging => (typeof id === 'string' ? (shown.get(id) ?? passed.get(id))?.[0] : undefined) ?? CONTENT_STAGING;
  return { answer: withSnapshots(answer, snapshots, (snapshot) => staged(snapshot, stagingOf(snapshot.id))), faults: [] };
}

/** The answer without any `staging` on its snapshots; the same object when it has none. */
export function withoutStagings(answer: unknown): unknown {
  if (!isRecord(answer) || !Array.isArray(answer.snapshots)) return answer;
  return withSnapshots(answer, answer.snapshots, (snapshot) => ('staging' in snapshot ? withoutStaging(snapshot) : snapshot));
}
