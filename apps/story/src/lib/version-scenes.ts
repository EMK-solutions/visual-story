import { segmentIdsOf, type Project } from '@visual-flow/story-core';
import type { StoryboardDoc, StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { oneLine, sceneShows, sceneStats } from '@/lib/storyboard-scenes';
import { SCENE_LIMITS, fitsSegments, type VersionScene } from '@/lib/version-record';

/**
 * Which scene of the document is which scene of a version, and how each stands (SS P5, ADR-014): the scenes a
 * version was made from, matched with the document's by id and words, and a state per scene. Pure and client-safe.
 */

/** The number of a segment id `s<n>`; nothing for another id. */
const segmentNumber = (id: string): number[] => (/^s\d+$/.test(id) ? [Number(id.slice(1))] : []);

/** The scenes of a project from before versions stored them, with the title and description of the guide's scene notes. */
function workedOut({ input }: StoryboardVersion, project: Project): VersionScene[] {
  const notes = (input.guide?.notes ?? []).filter((note) => note.scope === 'scene');
  return project.story.sceneIds.map((id, index) => {
    const scene = project.story.scenes[id];
    const numbers = (scene?.beats ?? []).flatMap(segmentIdsOf).flatMap(segmentNumber);
    const first = Math.min(...numbers);
    const note = notes.find((one) => one.segments?.[0] === first);
    const title = oneLine(note?.target ?? '') || oneLine(scene?.title ?? '') || `Scene ${index + 1}`;
    // The model may have written a longer title than a version can hold.
    return { sceneId: null, title: title.slice(0, SCENE_LIMITS.title), shows: note === undefined ? '' : sceneShows(note.text).slice(0, SCENE_LIMITS.shows), first, last: Math.max(...numbers), answerSceneId: id };
  });
}

/**
 * The scenes a version was made from. Old versions: from the project's scenes and beats, with the title and
 * description of the guide's scene note. Null when there is neither, or when they do not fit the script.
 */
export function scenesOfVersion(version: StoryboardVersion, project: Project | null): VersionScene[] | null {
  if (version.scenes !== undefined) return version.scenes;
  if (project === null) return null;
  const scenes = workedOut(version, project);
  return fitsSegments(scenes, version.input.script.segments.length) ? scenes : null;
}

const isSameWords = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((text, index) => text === b[index]);

/** The words of a scene of a version. */
const wordsOf = ({ first, last }: VersionScene, segments: readonly string[]): string[] => segments.slice(first - 1, last);

/** Whether a scene of the document and one of the version belong together. */
type Rule = (scene: StoryboardScene, words: readonly string[], made: VersionScene, madeWords: readonly string[]) => boolean;
const hasSameWords: Rule = (_scene, words, _made, madeWords) => words.length > 0 && isSameWords(words, madeWords);
const hasSameId: Rule = (scene, _words, made) => made.sceneId === scene.id;
/** Only for a version from before scenes had ids there. A blank title is no title. */
const hasOldTitle: Rule = (scene, _words, made) => made.sceneId === null && oneLine(scene.title) !== '' && oneLine(scene.title) === made.title;
/** One after the other over all scenes. The second: without ids, a copy above its original must not take the original's key frames. */
const RULES: readonly Rule[] = [
  (...args) => hasSameId(...args) && hasSameWords(...args),
  (...args) => hasOldTitle(...args) && hasSameWords(...args),
  hasSameWords,
  hasSameId,
  hasOldTitle,
];

/** For each scene of the document its scene in the version, each given once, and the scenes that are left. `segments`: the version's. */
export function matchScenes(
  scenes: readonly StoryboardScene[],
  made: readonly VersionScene[],
  segments: readonly string[],
): { bySceneId: ReadonlyMap<string, VersionScene>; removed: VersionScene[] } {
  const words = new Map(scenes.map((scene) => [scene.id, sceneStats(scene).segments]));
  const bySceneId = new Map<string, VersionScene>();
  const given = new Set<VersionScene>();
  for (const fits of RULES) {
    for (const scene of scenes) {
      if (bySceneId.has(scene.id)) continue;
      const found = made.find((one) => !given.has(one) && fits(scene, words.get(scene.id) ?? [], one, wordsOf(one, segments)));
      if (found === undefined) continue;
      bySceneId.set(scene.id, found);
      given.add(found);
    }
  }
  return { bySceneId, removed: made.filter((one) => !given.has(one)) };
}

export type SceneState = 'no-words' | 'no-key-frames' | 'script-changed' | 'needs-review' | 'approved';

export interface SceneStatus {
  sceneId: string;
  state: SceneState;
  /** Speech segments in the script now. */
  segments: number;
  made: VersionScene | null;
  /** Its key frames in the version, in story order. */
  frames: string[];
  /** How many of them are approved. */
  approved: number;
  /** Notes of the version on this scene or one of its key frames. */
  notes: number;
}

interface Board {
  version: StoryboardVersion;
  project: Project;
}

/** The key frames of a scene of the project, in story order, each once. */
function framesOf({ story }: Project, answerSceneId: string): string[] {
  const ids = (story.scenes[answerSceneId]?.beats ?? []).map((beat) => beat.snapshotId);
  const interim = new Set(story.snapshots.filter((snapshot) => snapshot.kind === 'interim').map(({ id }) => id));
  return [...new Set(ids)].filter((id) => !interim.has(id));
}

/** The first state that holds. A new title alone changes nothing. */
function stateOf(scene: StoryboardScene, words: readonly string[], made: { scene: VersionScene; words: readonly string[] } | null, isApproved: boolean): SceneState {
  if (words.length === 0) return 'no-words';
  if (made === null) return 'no-key-frames';
  if (!isSameWords(words, made.words) || sceneShows(scene.shows) !== sceneShows(made.scene.shows)) return 'script-changed';
  return isApproved ? 'approved' : 'needs-review';
}

/** How each scene of the document stands against the storyboard shown (null: none yet), and the scenes of it that the script no longer has. */
export function sceneStates(
  scenes: readonly StoryboardScene[],
  board: Board | null,
  marks: Pick<StoryboardDoc, 'notes' | 'approvals'>,
): { scenes: SceneStatus[]; removed: VersionScene[] } {
  const segments = board?.version.input.script.segments ?? [];
  const { bySceneId, removed } = matchScenes(scenes, board === null ? [] : (scenesOfVersion(board.version, board.project) ?? []), segments);
  const notes = marks.notes.filter((note) => note.versionId === board?.version.id);
  const approvals = new Set(marks.approvals.filter((approval) => approval.versionId === board?.version.id).map(({ frameId }) => frameId));
  const statuses = scenes.map((scene): SceneStatus => {
    const words = sceneStats(scene).segments;
    const made = bySceneId.get(scene.id) ?? null;
    const frames = board === null || made === null ? [] : framesOf(board.project, made.answerSceneId);
    const approved = frames.filter((id) => approvals.has(id)).length;
    const isHere = (scope: string, target = ''): boolean => (scope === 'scene' && target === made?.answerSceneId) || (scope === 'frame' && frames.includes(target));
    return {
      sceneId: scene.id,
      state: stateOf(scene, words, made === null ? null : { scene: made, words: wordsOf(made, segments) }, frames.length > 0 && approved === frames.length),
      segments: words.length,
      made,
      frames,
      approved,
      notes: notes.filter(({ scope, target }) => isHere(scope, target)).length,
    };
  });
  return { scenes: statuses, removed };
}
