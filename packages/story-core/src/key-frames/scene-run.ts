import { fixedFrameDifferences, fixedFrameFaults, type CompareOptions, type FixedInput, type KeyFramesSide } from './compare';
import { inBeatOrder } from './merge';
import { panelsOf, withCarriedPin, withCarriedTypes, type CarriedBase } from './scene-run-carried';
import { draftJoints, keptDraft } from './scene-run-draft';
import { stayingElements, withKeptFocus, withTakenOver, withWrittenSteps, type BaseFrame } from './scene-run-elements';
import { readKeyFramesAnswer, shownBeats } from './read';
import type { KeyFrameHint, KeyVisual } from './types';

/**
 * A run of scenes (SS P5, ADR-014): the storyboard reduced to the scenes that keep their key frames, which the
 * model gets as its own answer and adds new scenes to (`scene-run-merge.ts`). What kept key frames took over from
 * scenes that go, or that no longer come right before them, is written into them. Kept key frames are held to the
 * base as it was assembled, never to the reduced storyboard. An animated draft is cut the same way, with the moves that
 * are still played (`scene-run-draft.ts`). Pure; the inputs are never changed.
 */

export type RunScene =
  /** `sceneId`: of the base answer. `first`: its first segment in the new story, from 1. */
  | { kind: 'keep'; sceneId: string; first: number }
  /** `sceneId`: the id the answer must use. */
  | { kind: 'make'; sceneId: string; title: string; first: number; last: number };

/** A kept key frame that needs a new hint. */
export interface RunJoint {
  frameId: string;
  /** The kept key frame before it; null when a made scene is. */
  before: string | null;
  oldHint: KeyFrameHint | null;
  /** Of a draft: the kept scene it opens. Its picture can be one that an earlier scene shows too. */
  sceneId?: string;
}

export interface SceneRun {
  /** In story order. */
  scenes: readonly RunScene[];
  /** The kept scenes only: valid but for the hints of the joints, which are taken out. */
  answer: Record<string, unknown>;
  /** What kept frames are held to: the original base as it was assembled, its rows cut to the kept frames, in the new order, with the new segment ids. */
  held: KeyFramesSide;
  fixed: FixedInput;
  /** `3.1` per kept frame, as the new story numbers it. */
  labels: ReadonlyMap<string, string>;
  /** In story order. */
  joints: RunJoint[];
  /** Key visuals of the base that kept frames show less than twice. Their elements are still in `answer`. */
  reuse: KeyVisual[];
  /** The base is an animated draft (ADR-022): kept frames keep the moves into them, and a joint needs a new one instead of a hint. */
  isDraft?: true;
}

/** A key visual recurs: it is seen in at least this many key frames (`checks.ts`). */
const LEAST_FRAMES = 2;

type Json = Record<string, unknown>;
type Row = KeyFramesSide['sheet']['rows'][number];
type KeptScene = Extract<RunScene, { kind: 'keep' }>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const recordsOf = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const isKept = (scene: RunScene): scene is KeptScene => scene.kind === 'keep';

/** The number of a segment id `s<n>`; null for another id. */
const segmentNumber = (id: string): number | null => (/^s\d+$/.test(id) ? Number(id.slice(1)) : null);
const shifted = (id: string, distance: number): string => {
  const number = segmentNumber(id);
  return number === null ? id : `s${number + distance}`;
};

/** The segments the beats of a written scene speak. */
const segmentsIn = (answer: Json, sceneId: string): string[] =>
  recordsOf(recordsOf(answer.scenes).find((scene) => scene.id === sceneId)?.beats).flatMap(({ speechSegmentId, moreSegmentIds }) => [speechSegmentId, ...(Array.isArray(moreSegmentIds) ? (moreSegmentIds as unknown[]) : [])].filter((id): id is string => typeof id === 'string'));

/** How far the segments of each kept scene move: from its first segment in the base to its new one. */
function distancesOf(segmentsOf: (sceneId: string) => readonly string[], scenes: readonly KeptScene[]): ReadonlyMap<string, number> {
  return new Map(
    scenes.map(({ sceneId, first }) => {
      const numbers = segmentsOf(sceneId).flatMap((id) => segmentNumber(id) ?? []);
      return [sceneId, numbers.length === 0 ? 0 : first - Math.min(...numbers)];
    }),
  );
}

function shiftedBeat(beat: unknown, distance: number): unknown {
  if (!isRecord(beat) || distance === 0) return beat;
  const { speechSegmentId, moreSegmentIds } = beat;
  return {
    ...beat,
    ...(typeof speechSegmentId === 'string' ? { speechSegmentId: shifted(speechSegmentId, distance) } : {}),
    ...(Array.isArray(moreSegmentIds) ? { moreSegmentIds: moreSegmentIds.map((id: unknown) => (typeof id === 'string' ? shifted(id, distance) : id)) } : {}),
  };
}

/** The kept scenes as the base wrote them, in the new order, with their new segment ids. */
function keptScenes(answer: Json, scenes: readonly KeptScene[], distances: ReadonlyMap<string, number>): Json[] {
  const written = recordsOf(answer.scenes);
  return scenes.flatMap(({ sceneId }) => {
    const scene = written.find((one) => one.id === sceneId);
    if (scene === undefined) return [];
    return [Array.isArray(scene.beats) ? { ...scene, beats: scene.beats.map((beat: unknown) => shiftedBeat(beat, distances.get(sceneId) ?? 0)) } : scene];
  });
}

/** A kept frame that follows another frame than in the base; `isFirst`: it is the first of the story now. */
interface Moved extends RunJoint {
  isFirst: boolean;
}

/**
 * Only the first frame of a kept scene can come after another frame: inside a scene nothing moves. `hints`: as the base
 * wrote them, with what their words speak of also where the sheet left it out of `keeps`.
 */
function movedFrames(rows: readonly Row[], scenes: readonly RunScene[], hints: Readonly<Record<string, KeyFrameHint>>): Moved[] {
  const framesOf = (sceneId: string): Row[] => rows.filter((row) => row.sceneId === sceneId);
  return scenes.flatMap((scene, index): Moved[] => {
    const [row] = isKept(scene) ? framesOf(scene.sceneId) : [];
    if (row === undefined) return [];
    const isFirst = index === 0;
    const earlier = scenes[index - 1];
    const before = earlier !== undefined && isKept(earlier) ? (framesOf(earlier.sceneId).at(-1)?.snapshotId ?? null) : null;
    const wasBefore = rows[rows.indexOf(row) - 1]?.snapshotId ?? null;
    const isSame = isFirst ? wasBefore === null : before !== null && before === wasBefore;
    return isSame ? [] : [{ frameId: row.snapshotId, before, oldHint: row.hint === null ? null : (hints[row.snapshotId] ?? row.hint), isFirst }];
  });
}

const without = (snapshot: Json, dropped: string): Json => Object.fromEntries(Object.entries(snapshot).filter(([field]) => field !== dropped));

/** The base's key frames in story order, as written and as assembled; of a draft all its stills, in the order they are written in. */
function baseFrames({ project, sheet }: KeyFramesSide, answer: Json, isDraft: boolean): BaseFrame[] {
  const written = recordsOf(answer.snapshots);
  const ids = isDraft ? written.map(({ id }) => id) : sheet.rows.map(({ snapshotId }) => snapshotId);
  return ids.flatMap((snapshotId) => {
    const snapshot = written.find((one) => one.id === snapshotId);
    const still = project.story.snapshots.find((one) => one.id === snapshotId);
    return snapshot === undefined || still === undefined ? [] : [{ written: snapshot, still }];
  });
}

interface KeptFrames {
  ids: ReadonlySet<string>;
  /** Those that come after another one now. */
  moved: ReadonlySet<string>;
  /** The elements they show. */
  shown: ReadonlySet<string>;
}

/** The kept snapshots: a moved one without its hint, with what it took over written in; none names a parent frame that goes. */
function keptSnapshots(side: KeyFramesSide, answer: Json, { ids: kept, moved, shown }: KeptFrames, isDraft = false): Json[] {
  const frames = baseFrames(side, answer, isDraft);
  const base: CarriedBase = { frames, project: side.project, panels: panelsOf(answer) };
  const isMoved = (index: number): boolean => moved.has(frames[index]?.still.id ?? '');
  const carriedIn = (index: number): Json => without(withCarriedTypes(withCarriedPin(withTakenOver(frames, index, side.project), base, index, index), base, index, shown), 'hint');
  const movedIn = (index: number): Json => (isDraft ? withWrittenSteps(carriedIn(index), frames, index) : carriedIn(index));
  const next = (snapshot: Json, index: number): Json => {
    if (index === -1) return snapshot;
    if (isMoved(index)) return movedIn(index);
    const since = frames.map((_, at) => at).filter((at) => at < index && isMoved(at)).at(-1);
    return since === undefined ? snapshot : withCarriedPin(snapshot, base, index, since);
  };
  return recordsOf(answer.snapshots).flatMap((snapshot) => {
    if (typeof snapshot.id !== 'string' || !kept.has(snapshot.id)) return [];
    const index = frames.findIndex((frame) => frame.written === snapshot);
    const frame = next(snapshot, index);
    return [typeof frame.parentSnapshotId === 'string' && !kept.has(frame.parentSnapshotId) ? without(frame, 'parentSnapshotId') : frame];
  });
}

/** The key visuals of the base that kept frames show less than twice. */
function lostVisuals(side: KeyFramesSide, kept: ReadonlySet<string>): KeyVisual[] {
  return side.sheet.keyVisuals
    .filter((visual) => visual.frames.filter((id) => kept.has(id)).length < LEAST_FRAMES)
    .map(({ id, name, role, elementId }) => ({ id, name, role, elementId }));
}

/** Every scene of the base is kept in its place and none is made: the storyboard stays as it is. */
function isWhole(side: KeyFramesSide, scenes: readonly RunScene[]): boolean {
  const ids = [...new Set(side.sheet.rows.map((row) => row.sceneId))];
  return scenes.length === ids.length && scenes.every((scene, index) => isKept(scene) && scene.sceneId === ids[index]);
}

/** The ids of the elements the kept stills show. */
const shownIn = ({ project }: KeyFramesSide, kept: ReadonlySet<string>): string[] =>
  project.story.snapshots.filter(({ id }) => kept.has(id)).flatMap(({ states }) => Object.keys(states).filter((id) => states[id].opacity > 0));

/** An animated draft cut to the kept scenes: with the moves still played, the stills they cross, and its written order. */
function reducedDraft({ side, answer }: { side: KeyFramesSide; answer: Json }, written: readonly Json[], scenes: readonly RunScene[]): Json {
  const { transitions, order, moved } = keptDraft(answer, scenes);
  const kept = new Set(order);
  const shown = shownIn(side, kept);
  const snapshots = keptSnapshots(side, answer, { ids: kept, moved, shown: new Set(shown) }, true).sort((a, b) => order.indexOf(String(a.id)) - order.indexOf(String(b.id)));
  const elements = Array.isArray(answer.elements) ? { elements: stayingElements(answer.elements, { snapshots: [...snapshots, ...transitions], shown, keyVisualElements: [] }).map((element) => withKeptFocus(element, kept)) } : {};
  return { ...answer, ...elements, snapshots, scenes: [...written], transitions };
}

/** The base answer cut to the kept scenes (the rules of the reduction, SS P5 section 4). */
function reducedAnswer(base: { side: KeyFramesSide; answer: Json }, scenes: readonly Json[], kept: ReadonlySet<string>, moved: readonly Moved[], reuse: readonly KeyVisual[]): Json {
  const { side, answer } = base;
  const shown = shownIn(side, kept);
  const snapshots = keptSnapshots(side, answer, { ids: kept, moved: new Set(moved.map(({ frameId }) => frameId)), shown: new Set(shown) });
  const lost = new Set(reuse.map(({ id }) => id));
  const keyVisualElements = side.sheet.keyVisuals.map(({ elementId }) => elementId);
  return inBeatOrder({
    ...answer,
    ...(Array.isArray(answer.keyVisuals) ? { keyVisuals: answer.keyVisuals.filter((visual: unknown) => !isRecord(visual) || typeof visual.id !== 'string' || !lost.has(visual.id)) } : {}),
    ...(Array.isArray(answer.elements) ? { elements: stayingElements(answer.elements, { snapshots, shown, keyVisualElements }).map((element) => withKeptFocus(element, kept)) } : {}),
    snapshots,
    scenes: [...scenes],
  });
}

/** The rows of the kept frames in the new order with their new segments, and their labels in the new story. */
function heldRows(rows: readonly Row[], scenes: readonly RunScene[], shiftedIn: (id: string, sceneId: string) => string): { rows: Row[]; labels: Map<string, string> } {
  const labelled = scenes.flatMap((scene, index) =>
    isKept(scene)
      ? rows
          .filter((row) => row.sceneId === scene.sceneId)
          .map((row, at) => ({
            row: { ...row, segmentIds: row.segmentIds.map((id) => shiftedIn(id, scene.sceneId)) },
            label: `${index + 1}.${at + 1}`,
          }))
      : [],
  );
  return { rows: labelled.map(({ row }) => row), labels: new Map(labelled.map(({ row, label }) => [row.snapshotId, label])) };
}

/**
 * The rows of a draft in the new order. A picture can be shown in several scenes: its row stands in the first kept one,
 * with the words of the kept ones only.
 */
function draftRows(rows: readonly Row[], answer: Json, keeps: readonly KeptScene[], spokenIn: ReadonlyMap<string, readonly string[]>): Row[] {
  const seen = new Set<string>();
  return keeps.flatMap(({ sceneId }) =>
    shownBeats({ scenes: recordsOf(answer.scenes).filter((scene) => scene.id === sceneId) }).flatMap(({ snapshotId }) => {
      const row = rows.find((one) => one.snapshotId === snapshotId);
      if (row === undefined || seen.has(snapshotId)) return [];
      seen.add(snapshotId);
      return [{ ...row, sceneId, segmentIds: keeps.flatMap((scene) => row.segmentIds.filter((id) => spokenIn.get(scene.sceneId)?.includes(id))) }];
    }),
  );
}

/** `base`: the whole base answer without `notApplied`, and that answer assembled. `approved`: approved key frames of the base. `isDraft`: it is an animated draft, whose `tornScenes` are not kept. */
export function sceneRunOf(base: { side: KeyFramesSide; answer: unknown }, scenes: readonly RunScene[], approved: readonly string[], { isDraft = false }: { isDraft?: boolean } = {}): SceneRun {
  const { side } = base;
  const answer = isRecord(base.answer) ? base.answer : {};
  const keeps = scenes.filter(isKept);
  const spokenIn = new Map(isDraft ? keeps.map(({ sceneId }) => [sceneId, segmentsIn(answer, sceneId)] as const) : []);
  const distances = distancesOf((sceneId) => spokenIn.get(sceneId) ?? side.sheet.rows.filter((row) => row.sceneId === sceneId).flatMap((row) => row.segmentIds), keeps);
  // A picture of a draft can be shown again in another scene: its row has the words of both.
  const sceneOf = (id: string, sceneId: string): string => [...spokenIn].find(([, ids]) => ids.includes(id))?.[0] ?? sceneId;
  const { rows, labels } = heldRows(isDraft ? draftRows(side.sheet.rows, answer, keeps, spokenIn) : side.sheet.rows, scenes, (id, sceneId) => shifted(id, distances.get(sceneOf(id, sceneId)) ?? 0));
  const frames = rows.map((row) => row.snapshotId);
  const kept = new Set(frames);
  const moved = isDraft ? draftJoints(answer, scenes) : movedFrames(side.sheet.rows, scenes, readKeyFramesAnswer(answer).hints);
  const isUnchanged = isWhole(side, scenes);
  const reuse = isUnchanged ? [] : lostVisuals(side, kept);
  const written = keptScenes(answer, keeps, distances);
  return {
    scenes,
    answer: isUnchanged ? { ...answer, scenes: written } : isDraft ? reducedDraft({ side, answer }, written, scenes) : reducedAnswer({ side, answer }, written, kept, moved, reuse),
    held: { project: side.project, sheet: { ...side.sheet, rows } },
    fixed: {
      frames,
      approved: frames.filter((id) => approved.includes(id)),
      keyVisuals: side.sheet.keyVisuals.map(({ id }) => id).filter((id) => !reuse.some((visual) => visual.id === id)),
    },
    labels,
    joints: moved.filter(({ isFirst }) => !isFirst).map(({ isFirst: _isFirst, ...joint }) => joint),
    reuse,
    ...(isDraft ? { isDraft } : {}),
  };
}

/** The scene id for a new scene: `scene-<n>`, the first number free. */
export function newAnswerSceneId(taken: ReadonlySet<string>): string {
  let number = 1;
  while (taken.has(`scene-${number}`)) number += 1;
  return `scene-${number}`;
}

/** How the moves of the kept frames are compared before the model has answered: a joint has only a plain one from code. */
const movesOf = (run: SceneRun): CompareOptions => ({ moves: run.isDraft === true, newMoves: new Set(run.joints.map(({ frameId }) => frameId)) });

/**
 * Kept frames that differ from the base although the model has not answered yet, in words; [] mostly. `reduced`:
 * `run.answer` assembled with the kept segments. Its elements are written as in the base, so a change comes from the engine.
 */
export function sceneRunDrift(run: SceneRun, reduced: KeyFramesSide): string[] {
  return fixedFrameFaults(run.held, reduced, { ...run.fixed, keyVisuals: [] }, { labels: run.labels, fixedBy: 'scenes', isWrittenAlike: () => true, ...movesOf(run) });
}

/** Whether a kept scene can stay exactly as it is in a run. */
export interface KeptSceneFit {
  sceneId: string;
  /** Its key frames that would look different before the model has answered, in story order; none: it can stay. */
  drifting: string[];
}

/**
 * Per kept scene, whether it can stay exactly (`reduced`: as for `sceneRunDrift`). A scene with drifting frames cannot be
 * kept in this run: nothing the model may do makes them as they were, so the run is refused before it is paid for.
 */
export function keptSceneFits(run: SceneRun, reduced: KeyFramesSide): KeptSceneFit[] {
  const isDrifting = (frameId: string): boolean => fixedFrameDifferences(run.held, reduced, frameId, movesOf(run)).length > 0;
  return run.scenes.filter(isKept).map(({ sceneId }) => ({
    sceneId,
    drifting: run.held.sheet.rows.filter((row) => row.sceneId === sceneId && isDrifting(row.snapshotId)).map((row) => row.snapshotId),
  }));
}
