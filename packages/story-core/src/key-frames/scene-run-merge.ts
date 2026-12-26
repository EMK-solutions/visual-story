import type { Project, Snapshot } from '../types';
import { moveHolds, staysInMove } from './checks';
import { inBeatOrder, mergeUpdateAnswer, type MergedUpdate } from './merge';
import { frameOfStep } from './moves';
import { shownBeats } from './read';
import type { RunJoint, RunScene, SceneRun } from './scene-run';
import { moveCombinationFaults, type KeyFrameHint } from './types';

/**
 * The answer of a run of scenes (SS P5): the changes of the model merged into the reduced storyboard
 * (`mergeUpdateAnswer`), with new hints for kept key frames in a field of their own (`hints`), and a hint made by
 * code for a joint the model gave none. Says in words what the merge itself cannot take; the rest is found by the
 * checks of a whole answer and by `fixedFrameFaults`. Pure; the inputs are never changed.
 */

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const recordsOf = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const idIn = (value: Json): string => (typeof value.id === 'string' ? value.id : '');
type MadeScene = Extract<RunScene, { kind: 'make' }>;

const HINTS_SHAPE = '"hints" is an object with one complete hint per kept key frame: { "<key frame id>": { "moves": ["move"], "text": "…", "keeps": [] } }.';

/** `s3 to s4`, or `s3` for one segment. */
export const segmentRange = ({ first, last }: Pick<MadeScene, 'first' | 'last'>): string => (first === last ? `s${first}` : `s${first} to s${last}`);

/** `<id>-2`, `<id>-3`, …: the first that is free. */
function freeId(id: string, taken: ReadonlySet<string>): string {
  let number = 2;
  while (taken.has(`${id}-${number}`)) number += 1;
  return `${id}-${number}`;
}

/** The sent scenes; a beat of a scene that is not kept gets another id when a kept beat has it. */
function withFreeBeatIds(run: SceneRun, sent: unknown): unknown {
  if (!Array.isArray(sent)) return sent;
  const keptIds = new Set(recordsOf(run.answer.scenes).map(idIn));
  const beatIds = (scenes: unknown): string[] => recordsOf(scenes).flatMap((scene) => recordsOf(scene.beats).map(idIn));
  const keptBeats = new Set(beatIds(run.answer.scenes));
  const taken = new Set([...keptBeats, ...beatIds(sent)]);
  return sent.map((scene: unknown) => {
    if (!isRecord(scene) || keptIds.has(idIn(scene)) || !Array.isArray(scene.beats)) return scene;
    const beats = scene.beats.map((beat: unknown) => {
      if (!isRecord(beat) || !keptBeats.has(idIn(beat))) return beat;
      const id = freeId(idIn(beat), taken);
      taken.add(id);
      return { ...beat, id };
    });
    return { ...scene, beats };
  });
}

/** The scenes in the order of the run, unknown ones last. */
function inRunOrder(run: SceneRun, answer: Json): Json {
  if (!Array.isArray(answer.scenes)) return answer;
  const order = run.scenes.map(({ sceneId }) => sceneId);
  const place = (scene: Json): number => (order.includes(idIn(scene)) ? order.indexOf(idIn(scene)) : order.length);
  return inBeatOrder({ ...answer, scenes: recordsOf(answer.scenes).sort((a, b) => place(a) - place(b)) });
}

/** The answer with the hints of `hints` in the kept frames they name; one for the first frame of the story is dropped. */
function withHints(run: SceneRun, answer: Json, hints: unknown): MergedUpdate {
  if (hints === undefined || hints === null) return { answer, faults: [] };
  if (!isRecord(hints)) return { answer, faults: [HINTS_SHAPE] };
  const first = shownBeats(answer)[0]?.snapshotId;
  const sent = new Map(Object.entries(hints).filter(([id, hint]) => id !== first && hint !== null && hint !== undefined));
  const faults = [...sent.keys()].filter((id) => !run.fixed.frames.includes(id)).map((id) => `"hints" is for kept key frames; "${id}" is none. Write the hint into the key frame itself.`);
  const snapshots = recordsOf(answer.snapshots).map((snapshot) => {
    const id = idIn(snapshot);
    return sent.has(id) && run.fixed.frames.includes(id) ? { ...snapshot, hint: sent.get(id) } : snapshot;
  });
  return { answer: { ...answer, snapshots }, faults };
}

/** An entry with one field as the reduced storyboard has it, or without it. */
function restored(entry: Json, was: Json, field: string): Json {
  const rest = Object.fromEntries(Object.entries(entry).filter(([name]) => name !== field));
  return was[field] === undefined ? rest : { ...rest, [field]: was[field] };
}

/**
 * Kept scenes and fixed key visuals as they were, whatever is sent for them: a scene sent again may have more beats or
 * another order, which no check of the key frames sees. Then the key frames only such a beat showed go; one that no beat
 * shows for another reason stays, and is a fault.
 */
function withKeptEntries(run: SceneRun, answer: Json): Json {
  const restoredList = (field: 'scenes' | 'keyVisuals', isFixed: (id: string) => boolean): Json => {
    const was = new Map(recordsOf(run.answer[field]).map((entry) => [idIn(entry), entry]));
    return Array.isArray(answer[field]) ? { [field]: recordsOf(answer[field]).map((entry) => (isFixed(idIn(entry)) ? (was.get(idIn(entry)) ?? entry) : entry)) } : {};
  };
  const keptScenes = new Set(run.scenes.flatMap((scene) => (scene.kind === 'keep' ? [scene.sceneId] : [])));
  const next: Json = { ...answer, ...restoredList('scenes', (id) => keptScenes.has(id)), ...restoredList('keyVisuals', (id) => run.fixed.keyVisuals.includes(id)) };
  const shownIn = (scenes: Json[]): string[] => shownBeats({ scenes }).map((beat) => beat.snapshotId);
  const needed = new Set([...shownIn(recordsOf(next.scenes)), ...recordsOf(run.answer.snapshots).map(idIn)]);
  const dropped = new Set(shownIn(recordsOf(answer.scenes).filter((scene) => keptScenes.has(idIn(scene)))).filter((id) => !needed.has(id)));
  return Array.isArray(next.snapshots) ? { ...next, snapshots: recordsOf(next.snapshots).filter((frame) => !dropped.has(idIn(frame))) } : next;
}

/**
 * What a run never changes in a kept key frame, though no check sees it (`fixedFrameFaults` allows a new title and a new
 * hint): its title, and its hint when it comes after the same frame as before.
 */
function withKeptWords(run: SceneRun, answer: Json): Json {
  if (!Array.isArray(answer.snapshots)) return answer;
  const joints = new Set(run.joints.map(({ frameId }) => frameId));
  const kept = new Map(recordsOf(run.answer.snapshots).map((entry) => [idIn(entry), entry]));
  const snapshots = recordsOf(answer.snapshots).map((frame) => {
    const was = kept.get(idIn(frame));
    if (was === undefined) return frame;
    const titled = restored(frame, was, 'title');
    return joints.has(idIn(frame)) ? titled : restored(titled, was, 'hint');
  });
  return { ...answer, snapshots };
}

/** Scenes to make that are not there, and scenes that are neither kept nor to be made. */
function sceneFaults(run: SceneRun, answer: Json): string[] {
  const ids = recordsOf(answer.scenes).map(idIn).filter((id) => id !== '');
  const missing = run.scenes.flatMap((scene, index) =>
    scene.kind === 'keep' || ids.includes(scene.sceneId)
      ? []
      : [`Scene ${index + 1} "${scene.title}" is missing: send it in "scenes" with the id "${scene.sceneId}" and beats for ${segmentRange(scene)}.`],
  );
  const given = run.scenes.flatMap((scene) => (scene.kind === 'make' ? [`"${scene.sceneId}"`] : [])).join(', ');
  const unknown = ids.filter((id) => !run.scenes.some(({ sceneId }) => sceneId === id)).map((id) => `Scene "${id}" is not one of the scenes to make. Use the ids given: ${given}.`);
  return [...missing, ...unknown];
}

/** Sent key frames with the id of a kept one that a scene other than the kept ones shows. */
function takenFrameFaults(run: SceneRun, changes: Json, answer: Json): string[] {
  const keptScenes = new Set(run.scenes.flatMap((scene) => (scene.kind === 'keep' ? [scene.sceneId] : [])));
  const shown = new Set(shownBeats({ scenes: recordsOf(answer.scenes).filter((scene) => !keptScenes.has(idIn(scene))) }).map((beat) => beat.snapshotId));
  const sent = new Set(recordsOf(changes.snapshots).map(idIn));
  return run.fixed.frames.filter((id) => sent.has(id) && shown.has(id)).map((id) => `Key frame id "${id}" is taken by a kept key frame: give the new key frame another id.`);
}

/**
 * The sent transitions of a run on a draft. One into a kept frame that is no joint is left out: that move stays. One
 * with the id of a kept move it does not replace gets another id.
 */
function withFreeMoves(run: SceneRun, sent: unknown): unknown {
  if (!Array.isArray(sent)) return sent;
  const joints = new Set(run.joints.map(({ frameId }) => frameId));
  const shown = new Set(shownBeats(run.answer).map(({ snapshotId }) => snapshotId));
  const isKeptMove = ({ toSnapshotId }: Json): boolean => {
    const frame = typeof toSnapshotId === 'string' ? frameOfStep(toSnapshotId) : '';
    return shown.has(frame) && !joints.has(frame);
  };
  const keptMoves = new Set(recordsOf(run.answer.transitions).map(idIn));
  const taken = new Set([...keptMoves, ...recordsOf(sent).map(idIn)]);
  return sent
    .filter((move: unknown) => !isRecord(move) || !isKeptMove(move))
    .map((move: unknown) => {
      if (!isRecord(move) || !keptMoves.has(idIn(move))) return move;
      const id = freeId(idIn(move), taken);
      taken.add(id);
      return { ...move, id };
    });
}

/**
 * The ids of sent snapshots that are not taken: one that only a kept scene sent again would show, and a kept interim
 * picture with a beat of its own, which no comparison of the key frames sees.
 */
function unwantedSnapshots(run: SceneRun, scenes: unknown, kept: ReadonlySet<string>): Set<string> {
  const framesOf = (list: Json[]): string[] => shownBeats({ scenes: list }).map(({ snapshotId }) => snapshotId);
  const isKeptScene = (scene: Json): boolean => kept.has(idIn(scene));
  const sent = recordsOf(scenes);
  const needed = new Set([...framesOf(sent.filter((scene) => !isKeptScene(scene))), ...recordsOf(run.answer.snapshots).map(idIn)]);
  const interim = shownBeats(run.answer).map(({ snapshotId }) => snapshotId).filter((id) => !run.fixed.frames.includes(id));
  return new Set([...framesOf(sent.filter(isKeptScene)).filter((id) => !needed.has(id)), ...interim]);
}

/** The changes of the model in the reduced draft: its kept scenes and their moves are left as they are, whatever is sent for them. */
function mergeDraftRun(run: SceneRun, changes: Json): MergedUpdate {
  const { hints: _hints, notApplied: _notApplied, keyVisuals: _keyVisuals, transitions, scenes, remove, ...rest } = changes;
  const kept = new Set(run.scenes.flatMap((scene) => (scene.kind === 'keep' ? [scene.sceneId] : [])));
  const free = withFreeBeatIds(run, scenes);
  const sentScenes = Array.isArray(free) ? free.filter((scene: unknown) => !isRecord(scene) || !kept.has(idIn(scene))) : free;
  const sentIds = new Set(recordsOf(sentScenes).map(idIn));
  const unwanted = unwantedSnapshots(run, scenes, kept);
  const written = new Set(recordsOf(run.answer.snapshots).map(idIn));
  const isExtra = (id: unknown): boolean => typeof id === 'string' && unwanted.has(id) && !written.has(id);
  const without = (list: unknown, isOut: (entry: Json) => boolean): unknown => (Array.isArray(list) ? list.filter((entry: unknown) => !isRecord(entry) || !isOut(entry)) : list);
  const sent = {
    ...rest,
    ...(rest.snapshots === undefined ? {} : { snapshots: without(rest.snapshots, (snapshot) => unwanted.has(idIn(snapshot))) }),
    ...(scenes === undefined ? {} : { scenes: sentScenes }),
    ...(transitions === undefined ? {} : { transitions: withFreeMoves(run, without(transitions, (move) => isExtra(move.fromSnapshotId) || isExtra(move.toSnapshotId))) }),
    // The model can only name moves of kept scenes there.
    ...(remove === undefined ? {} : { remove: isRecord(remove) ? Object.fromEntries(Object.entries(remove).filter(([field]) => field !== 'transitions')) : remove }),
  };
  // Every scene in its place from the start: which moves are played follows from the order of the beats.
  const keptScenes = new Map(recordsOf(run.answer.scenes).map((scene) => [idIn(scene), scene]));
  const base = { ...run.answer, scenes: run.scenes.flatMap(({ kind, sceneId }) => keptScenes.get(sceneId) ?? (kind === 'make' && sentIds.has(sceneId) ? [{ id: sceneId, beats: [] }] : [])) };
  const merged = mergeUpdateAnswer(base, sent, { isDraft: true });
  if (merged.answer === null) return merged;
  return { answer: withKeptWords(run, merged.answer), faults: [...sceneFaults(run, merged.answer), ...takenFrameFaults(run, rest, merged.answer), ...merged.faults] };
}

/** The changes of the model in the reduced storyboard. Null when they are not one object; every other fault leaves the merge as far as it goes. */
export function mergeSceneRun(run: SceneRun, changes: unknown): MergedUpdate {
  if (!isRecord(changes)) return mergeUpdateAnswer(run.answer, changes);
  if (run.isDraft === true) return mergeDraftRun(run, changes);
  const { hints, notApplied: _notApplied, ...sent } = changes;
  const rest = 'scenes' in sent ? { ...sent, scenes: withFreeBeatIds(run, sent.scenes) } : sent;
  const merged = mergeUpdateAnswer(run.answer, rest);
  if (merged.answer === null) return merged;
  const ordered = inRunOrder(run, withKeptEntries(run, merged.answer));
  const hinted = withHints(run, ordered, hints);
  return { answer: hinted.answer === null ? null : withKeptWords(run, hinted.answer), faults: [...sceneFaults(run, ordered), ...takenFrameFaults(run, rest, ordered), ...hinted.faults, ...merged.faults] };
}

/** The hint of a joint when nothing of its old one holds. */
const FADE_HINT: KeyFrameHint = { moves: ['fade'], text: 'The picture changes to the next scene.', keeps: [] };

/** What still holds of a joint's old hint after the frame that is before it now; a fade when nothing it moves or nothing it keeps is left, as its words then speak of what is gone. */
function settledHint({ frameId, oldHint }: RunJoint, project: Project, before: Snapshot, after: Snapshot): KeyFrameHint {
  const moves = oldHint?.moves.filter((move) => moveHolds(project, move, before, after)) ?? [];
  const keeps = oldHint?.keeps.filter((id) => staysInMove(project, before, after, id)) ?? [];
  const isLost = oldHint !== null && oldHint.keeps.length > 0 && keeps.length === 0;
  if (oldHint === null || isLost || moves.length === 0 || moveCombinationFaults(frameId, moves).length > 0) return { ...FADE_HINT, moves: [...FADE_HINT.moves], keeps: [] };
  return { moves, text: oldHint.text, keeps };
}

/** Hints for joints that still have none, once the merged storyboard is assembled (`project`); the same object when nothing is missing. */
export function settleJoints(run: SceneRun, answer: Record<string, unknown>, project: Project): Record<string, unknown> {
  const order = shownBeats(answer).map((beat) => beat.snapshotId);
  const stillOf = (id: string | undefined): Snapshot | undefined => project.story.snapshots.find((snapshot) => snapshot.id === id);
  const missing = recordsOf(answer.snapshots).filter(({ hint }) => hint === undefined || hint === null).map(idIn);
  const settled = new Map(
    run.joints.flatMap((joint): Array<[string, KeyFrameHint]> => {
      const before = stillOf(order[order.indexOf(joint.frameId) - 1]);
      const after = stillOf(joint.frameId);
      return missing.includes(joint.frameId) && before && after ? [[joint.frameId, settledHint(joint, project, before, after)]] : [];
    }),
  );
  if (settled.size === 0) return answer;
  return { ...answer, snapshots: recordsOf(answer.snapshots).map((snapshot) => (settled.has(idIn(snapshot)) ? { ...snapshot, hint: settled.get(idIn(snapshot)) } : snapshot)) };
}
