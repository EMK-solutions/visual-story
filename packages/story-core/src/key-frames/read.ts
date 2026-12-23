import type { z } from 'zod';
import {
  HINT_MOVES,
  KEY_FRAME_LIMITS,
  keyFrameHintSchema,
  keyVisualSchema,
  moveCombinationFaults,
  movePlay,
  FALLBACK_MOVES,
  type HintMove,
  type KeyFrameHint,
  type KeyVisual,
} from './types';

/**
 * Reads a storyboard answer (ADR-010): the shape, the key frames, the beats that show them, the key
 * visuals and the hints. Gives the answer as spec v3 (hints and key visuals taken off, transitions made
 * from the hint words) for `assembleFreeStory`, and the faults to send back to the model.
 */

export interface KeyFramesRead {
  /** The answer as spec v3: `hint` taken off every snapshot, `keyVisuals` left out, `transitions` from `hintTransitions`. Null when the answer is not one object. A new object: the answer is never changed. */
  v3: Record<string, unknown> | null;
  /** The ids of the snapshots, in written order (those with a string `id`). */
  frameIds: string[];
  /** By snapshot id: the hint of every frame after the first whose hint reads. */
  hints: Readonly<Record<string, KeyFrameHint>>;
  /** The entries of `keyVisuals` that read, in written order (an entry with a fault is left out). */
  keyVisuals: KeyVisual[];
  faults: string[];
  /** False when a fault of the shape keeps the answer from being assembled. */
  canAssemble: boolean;
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Faults of one kind; `stops`: they keep the answer from being assembled. */
interface Faults {
  faults: string[];
  stops: boolean;
}

const sentence = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);
/** `<path>: <message>.`, or `<message>.` when the issue is on the whole value. */
const issueText = (issue: z.core.$ZodIssue): string => {
  const path = issue.path.map(String).join('.');
  return sentence(path === '' ? issue.message : `${path}: ${issue.message}`);
};
/** `hint <path>: <message>.`, or `hint: <message>.` when the issue is on the whole hint. */
const hintIssueText = (issue: z.core.$ZodIssue): string => (issue.path.length === 0 ? `hint: ${issueText(issue)}` : `hint ${issueText(issue)}`);

function shapeFaults(answer: Json): Faults {
  const transitions = answer.transitions;
  const isEmptyList = Array.isArray(transitions) && transitions.length === 0;
  if (transitions === undefined || isEmptyList) return { faults: [], stops: false };
  return { faults: ['Leave out "transitions": in a storyboard code makes the moves from the hints.'], stops: true };
}

function snapshotFaults(snapshots: readonly unknown[]): Faults {
  const faults: string[] = [];
  snapshots.forEach((snapshot, index) => {
    if (!isRecord(snapshot) || typeof snapshot.id !== 'string') {
      faults.push(`Snapshot ${index + 1} has no "id".`);
      return;
    }
    const id = snapshot.id;
    if (snapshot.kind !== undefined && snapshot.kind !== 'key') faults.push(`Snapshot "${id}" is interim: a storyboard has key frames only.`);
    for (const field of ['reveal', 'build'] as const) {
      if (field in snapshot) faults.push(`Key frame "${id}": a key frame is still; leave out "${field}" and say "build" in its hint.`);
    }
  });
  return { faults, stops: faults.length > 0 };
}

const IDS_OF = { snapshots: 'Key frame', elements: 'Element', scenes: 'Scene' } as const;

/** Ids longer than `KEY_FRAME_LIMITS.id` of the key frames, elements and scenes (the studio keeps notes and approvals by them). */
function idLengthFaults(answer: Json): Faults {
  const faults = (Object.keys(IDS_OF) as Array<keyof typeof IDS_OF>).flatMap((list) =>
    listOf(answer[list])
      .filter(isRecord)
      .map((item) => item.id)
      .filter((id): id is string => typeof id === 'string' && id.length > KEY_FRAME_LIMITS.id)
      .map((id) => `${IDS_OF[list]} "${id.slice(0, 40)}…" has an id of ${id.length} characters: an id has at most ${KEY_FRAME_LIMITS.id}.`),
  );
  return { faults, stops: faults.length > 0 };
}

export interface ShownBeat {
  id: string;
  snapshotId: string;
}

/** The beats of the answer that name a snapshot, scene by scene. */
export function shownBeats(answer: Json): ShownBeat[] {
  return listOf(answer.scenes)
    .filter(isRecord)
    .flatMap((scene) => listOf(scene.beats).filter(isRecord))
    .filter((beat): beat is Json & { snapshotId: string } => typeof beat.snapshotId === 'string')
    .map((beat) => ({ id: typeof beat.id === 'string' ? beat.id : '?', snapshotId: beat.snapshotId }));
}

function beatFaults(beats: readonly ShownBeat[], frameIds: readonly string[]): Faults {
  const faults = beats
    .filter((beat) => !frameIds.includes(beat.snapshotId))
    .map((beat) => `Beat "${beat.id}" shows "${beat.snapshotId}", which is no snapshot.`);
  let eachOnce = true;
  for (const id of frameIds) {
    const count = beats.filter((beat) => beat.snapshotId === id).length;
    if (count === 1) continue;
    eachOnce = false;
    faults.push(
      count === 0
        ? `Key frame "${id}" is shown by no beat: every key frame is shown by one beat.`
        : `Key frame "${id}" is shown by ${count} beats: a key frame is shown once; give its beat more segments in "moreSegmentIds".`,
    );
  }
  const shown = beats.map((beat) => beat.snapshotId).filter((id) => frameIds.includes(id));
  if (eachOnce && shown.some((id, index) => id !== frameIds[index])) {
    faults.push(`The beats show the key frames in another order than they are written (shown: ${shown.join(', ')}). Write the snapshots in the order the beats show them.`);
  }
  return { faults, stops: faults.length > 0 };
}

/** How a fault names a key visual entry: by its id, or by its place in the list when it has none. */
const keyVisualName = (entry: unknown, index: number): string => (isRecord(entry) && typeof entry.id === 'string' && entry.id !== '' ? `"${entry.id}"` : String(index + 1));

/** One key visual entry: its fault, or the entry when it reads and is new. */
function keyVisualEntry(entry: unknown, index: number, kept: readonly KeyVisual[], elementIds: ReadonlySet<string>): KeyVisual | string {
  const parsed = keyVisualSchema.safeParse(entry);
  if (!parsed.success) return `Key visual ${keyVisualName(entry, index)}: ${issueText(parsed.error.issues[0])}`;
  const visual = parsed.data;
  if (kept.some((other) => other.id === visual.id)) return `Key visual "${visual.id}" is named twice.`;
  const same = kept.find((other) => other.elementId === visual.elementId);
  if (same) return `Key visuals "${same.id}" and "${visual.id}" are one element, "${visual.elementId}".`;
  if (!elementIds.has(visual.elementId)) {
    return `Key visual "${visual.id}": "elementId" names "${visual.elementId}", which is no element of "elements" (a key visual is a whole element, not a part of one).`;
  }
  return visual;
}

export const NO_KEY_VISUAL = 'Name at least one key visual: an element that recurs across the key frames.';

/** `drawnCount`: the key frames that are not filled by the speaker. */
function readKeyVisuals(answer: Json, drawnCount: number): { keyVisuals: KeyVisual[]; faults: string[] } {
  const list = answer.keyVisuals;
  if (!Array.isArray(list)) return { keyVisuals: [], faults: ['The answer has no "keyVisuals" list: name the elements that recur across key frames.'] };
  const faults: string[] = [];
  if (list.length === 0 && drawnCount >= 2) faults.push(NO_KEY_VISUAL);
  if (list.length > KEY_FRAME_LIMITS.keyVisuals) faults.push(`At most ${KEY_FRAME_LIMITS.keyVisuals} key visuals.`);
  const elementIds = new Set(
    listOf(answer.elements)
      .filter(isRecord)
      .map((element) => element.id)
      .filter((id): id is string => typeof id === 'string'),
  );
  const keyVisuals: KeyVisual[] = [];
  list.slice(0, KEY_FRAME_LIMITS.keyVisuals).forEach((entry, index) => {
    const read = keyVisualEntry(entry, index, keyVisuals, elementIds);
    if (typeof read === 'string') faults.push(read);
    else keyVisuals.push(read);
  });
  return { keyVisuals, faults };
}

/** Whether the speaker fills a frame (`staging/write.ts` wrote it): nothing on it is seen, so nothing can recur there. */
const isSpeakerFrame = ({ staging }: Json): boolean => isRecord(staging) && staging.kind === 'speaker';

const isHintMove = (value: unknown): value is HintMove => typeof value === 'string' && (HINT_MOVES as readonly string[]).includes(value);

/** The faults of a hint's `moves` (the field and its words), or of a `move` written instead. */
function movesFaults(frameId: string, hint: Json): string[] {
  if ('move' in hint) return [`Key frame "${frameId}": write the words of the hint as a list, "moves": ["…"].`];
  const moves = hint.moves;
  if (!Array.isArray(moves) || moves.length === 0 || moves.length > KEY_FRAME_LIMITS.moves || !moves.every(isHintMove)) {
    return [`Key frame "${frameId}": "moves" holds 1 to 3 of ${HINT_MOVES.join(', ')}.`];
  }
  const twice = moves.filter((move, index) => moves.indexOf(move) !== index);
  if (twice.length > 0) return [...new Set(twice)].map((word) => `Key frame "${frameId}": "moves" lists "${word}" twice.`);
  return moveCombinationFaults(frameId, moves);
}

/** One frame's hint: the hint when it reads, else its faults. */
function readHint(frameId: string, previousId: string, hint: unknown): KeyFrameHint | string[] {
  if (hint === undefined || hint === null) return [`Key frame "${frameId}" has no "hint": say how the story gets into it from "${previousId}": { "moves", "text", "keeps" }.`];
  const faults = isRecord(hint) ? movesFaults(frameId, hint) : [];
  // The words are judged above; the schema reads the other fields, with words that read in their place.
  const rest = isRecord(hint) ? { ...Object.fromEntries(Object.entries(hint).filter(([key]) => key !== 'move')), moves: FALLBACK_MOVES } : hint;
  const parsed = keyFrameHintSchema.safeParse(rest);
  if (!parsed.success) faults.push(...parsed.error.issues.map((issue) => `Key frame "${frameId}": ${hintIssueText(issue)}`));
  if (faults.length > 0 || !parsed.success || !isRecord(hint)) return faults;
  return { ...parsed.data, moves: [...(hint.moves as HintMove[])] };
}

function readHints(snapshots: readonly Json[]): { hints: Record<string, KeyFrameHint>; faults: string[] } {
  const hints: Record<string, KeyFrameHint> = {};
  const faults: string[] = [];
  snapshots.forEach((snapshot, index) => {
    if (index === 0) return;
    const id = snapshot.id as string;
    const read = readHint(id, snapshots[index - 1].id as string, snapshot.hint);
    if (Array.isArray(read)) faults.push(...read);
    else hints[id] = read;
  });
  return { hints, faults };
}

/** One transition per pair of consecutive frames: `kf-<to>`, timed by `movePlay(hint.moves)`, `FALLBACK_MOVES` when the frame has no hint that reads. */
export function hintTransitions(frameIds: readonly string[], hints: Readonly<Record<string, KeyFrameHint>>): Record<string, unknown>[] {
  return frameIds.slice(1).map((toId, index) => ({
    id: `kf-${toId}`,
    fromSnapshotId: frameIds[index],
    toSnapshotId: toId,
    ...movePlay(hints[toId]?.moves ?? FALLBACK_MOVES),
    path: 'straight',
  }));
}

/** The answer as spec v3: snapshots copied without `hint`, no `keyVisuals`, the code-made transitions. */
function v3Of(answer: Json, frameIds: readonly string[], hints: Readonly<Record<string, KeyFrameHint>>): Json {
  const rest = Object.fromEntries(Object.entries(answer).filter(([key]) => key !== 'keyVisuals'));
  const snapshots = Array.isArray(answer.snapshots)
    ? answer.snapshots.map((snapshot: unknown) => {
        if (!isRecord(snapshot)) return snapshot;
        return Object.fromEntries(Object.entries(snapshot).filter(([key]) => key !== 'hint'));
      })
    : answer.snapshots;
  return { ...rest, snapshots, transitions: hintTransitions(frameIds, hints) };
}

/** Reads a storyboard answer (the value `parseAnswer` gives). Never changes it. */
export function readKeyFramesAnswer(answer: unknown): KeyFramesRead {
  if (!isRecord(answer)) return { v3: null, frameIds: [], hints: {}, keyVisuals: [], faults: ['The answer is not one JSON object.'], canAssemble: false };
  const snapshots = listOf(answer.snapshots);
  const frames = snapshots.filter((snapshot): snapshot is Json => isRecord(snapshot) && typeof snapshot.id === 'string');
  const frameIds = frames.map((frame) => frame.id as string);
  const shape = shapeFaults(answer);
  const ids = idLengthFaults(answer);
  const snapshotRead = snapshotFaults(snapshots);
  const beats = beatFaults(shownBeats(answer), frameIds);
  const visuals = readKeyVisuals(answer, frames.filter((frame) => !isSpeakerFrame(frame)).length);
  const { hints, faults: hintFaults } = readHints(frames);
  return {
    v3: v3Of(answer, frameIds, hints),
    frameIds,
    hints,
    keyVisuals: visuals.keyVisuals,
    faults: [...shape.faults, ...ids.faults, ...snapshotRead.faults, ...beats.faults, ...visuals.faults, ...hintFaults],
    canAssemble: !shape.stops && !ids.stops && !snapshotRead.stops && !beats.stops,
  };
}
