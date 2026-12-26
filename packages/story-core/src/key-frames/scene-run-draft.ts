import { frameOfStep } from './moves';
import { shownBeats } from './read';
import type { RunJoint, RunScene } from './scene-run';

/**
 * What a run of scenes keeps of an animated draft (ADR-022, DN5): its moves, the stills they cross and the order its
 * snapshots are written in, which headers and changed words follow. Pure; the inputs are never changed.
 */

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const recordsOf = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const idIn = (value: Json): string => (typeof value.id === 'string' ? value.id : '');

/** The frames the beats of each scene show, in order of play. */
function framesByScene(answer: Json): Map<string, string[]> {
  return new Map(recordsOf(answer.scenes).map((scene) => [idIn(scene), shownBeats({ scenes: [scene] }).map((beat) => beat.snapshotId)]));
}

const keptIds = (scenes: readonly RunScene[]): Set<string> => new Set(scenes.flatMap((scene) => (scene.kind === 'keep' ? [scene.sceneId] : [])));

/** The kept scenes that show a picture which a scene that goes shows first: it goes with that scene, so they cannot stay. */
export function tornScenes(answer: unknown, scenes: readonly RunScene[]): string[] {
  const frames = framesByScene(isRecord(answer) ? answer : {});
  const kept = keptIds(scenes);
  const owner = new Map([...frames].reverse().flatMap(([sceneId, ids]) => ids.map((id) => [id, sceneId] as const)));
  const gone = new Set([...owner].flatMap(([id, sceneId]) => (kept.has(sceneId) ? [] : [id])));
  return scenes.flatMap((scene) => (scene.kind === 'keep' && (frames.get(scene.sceneId) ?? []).some((id) => gone.has(id)) ? [scene.sceneId] : []));
}

/** The frames of the kept scenes that play one after the other with nothing new between them. */
function keptRuns(frames: ReadonlyMap<string, string[]>, scenes: readonly RunScene[]): string[][] {
  return scenes.reduce<string[][]>((runs, scene) => (scene.kind === 'make' ? [...runs, []] : [...runs.slice(0, -1), [...(runs.at(-1) ?? []), ...(frames.get(scene.sceneId) ?? [])]]), [[]]);
}

const pairKey = (from: unknown, to: unknown): string => `${String(from)}\u0000${String(to)}`;
const frameIn = (id: unknown): string => (typeof id === 'string' ? frameOfStep(id) : '');

/** The first frame of each kept scene that comes after another frame than in the base; `isFirst`: it opens the story now. */
export function draftJoints(answer: Json, scenes: readonly RunScene[]): Array<RunJoint & { isFirst: boolean }> {
  const frames = framesByScene(answer);
  const order = [...frames.keys()].filter((id) => (frames.get(id) ?? []).length > 0);
  return scenes.flatMap((scene, index) => {
    const [frameId] = scene.kind === 'keep' ? (frames.get(scene.sceneId) ?? []) : [];
    if (frameId === undefined) return [];
    const earlier = scenes[index - 1];
    const before = earlier?.kind === 'keep' ? (frames.get(earlier.sceneId)?.at(-1) ?? null) : null;
    const wasBefore = frames.get(order[order.indexOf(scene.sceneId) - 1] ?? '')?.at(-1) ?? null;
    const isSame = index === 0 ? wasBefore === null : before !== null && before === wasBefore;
    return isSame ? [] : [{ frameId, before, oldHint: null, sceneId: scene.sceneId, isFirst: index === 0 }];
  });
}

export interface KeptDraft {
  transitions: Json[];
  /** The snapshots that stay, in the order they are written in now: the frames, and the stills the kept moves cross. */
  order: string[];
  /** Those that are written after another snapshot than in the base. */
  moved: ReadonlySet<string>;
}

export function keptDraft(answer: Json, scenes: readonly RunScene[]): KeptDraft {
  const frames = framesByScene(answer);
  const runs = keptRuns(frames, scenes);
  const shown = runs.flat();
  const played = new Set(runs.flatMap((run) => run.slice(1).map((to, index) => pairKey(run[index], to))));
  const isKept = ({ fromSnapshotId, toSnapshotId }: Json): boolean => {
    const [from, to] = [frameIn(fromSnapshotId), frameIn(toSnapshotId)];
    return from === to ? shown.includes(from) : played.has(pairKey(from, to));
  };
  const transitions = recordsOf(answer.transitions).filter(isKept);
  const leadsTo = new Map(transitions.flatMap((move) => recordsOf(move.via).map((stop) => [String(stop.snapshotId), frameIn(move.toSnapshotId)] as const)));
  const written = recordsOf(answer.snapshots).map(idIn);
  const staying = written.filter((id) => shown.includes(id) || leadsTo.has(id));
  const old = [...frames.keys()].filter((id) => keptIds(scenes).has(id));
  const isReordered = scenes.flatMap((scene) => (scene.kind === 'keep' ? [scene.sceneId] : [])).some((id, index) => id !== old[index]);
  const place = (id: string): number => (shown.includes(id) ? shown.indexOf(id) : shown.indexOf(leadsTo.get(id) ?? '') - 0.5);
  const order = isReordered ? [...staying].sort((a, b) => place(a) - place(b)) : staying;
  // New frames are written before the first frame of the run that follows them.
  const afterNew = new Set(runs.slice(1).flatMap((run) => run.slice(0, 1)));
  const moved = new Set(order.filter((id, index) => afterNew.has(id) || (written[written.indexOf(id) - 1] ?? null) !== (order[index - 1] ?? null)));
  return { transitions, order, moved };
}
