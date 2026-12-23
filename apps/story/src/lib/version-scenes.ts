import { sameStaging, segmentIdsOf, type Project } from '@visual-flow/story-core';
import { layoutOfVersion, stagingAt, stagingOfScene, type StoryFormat } from '@/lib/story-format';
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

/** What of a scene is not as its key frames were made. `shape`: that of the whole story, so its layout is not named too. */
export type SceneChangeKind = 'shape' | 'words' | 'shows' | 'layout';

/** The script and the format as they are now. */
export interface ScriptNow {
  scenes: readonly StoryboardScene[];
  format: StoryFormat;
}

export interface SceneStatus {
  sceneId: string;
  state: SceneState;
  /** What changed, in a fixed order; [] unless `state` is `script-changed`. */
  changes: SceneChangeKind[];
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

const CHANGE_KINDS: readonly SceneChangeKind[] = ['shape', 'words', 'shows', 'layout'];

/** What changed in a scene since its key frames were made. A new title is no change, and a layout counts as it is used, not as it is written. The description of a scene that the speaker fills does not count. */
function changesOf(scene: StoryboardScene, words: readonly string[], made: VersionScene, { input }: StoryboardVersion, format: StoryFormat): SceneChangeKind[] {
  const layout = layoutOfVersion({ input });
  const isNewShape = layout.shape !== format.shape;
  const [now, then] = [stagingOfScene(scene, format), stagingAt(layout, made.first)];
  // Nothing is drawn where the speaker fills the picture, so the description is not used.
  const isNeverDrawn = now.kind === 'speaker' && then.kind === 'speaker';
  const found: Readonly<Record<SceneChangeKind, boolean>> = {
    shape: isNewShape,
    words: !isSameWords(words, wordsOf(made, input.script.segments)),
    shows: !isNeverDrawn && sceneShows(scene.shows) !== sceneShows(made.shows),
    layout: !isNewShape && !sameStaging(now, then),
  };
  return CHANGE_KINDS.filter((kind) => found[kind]);
}

/** The first state that holds. */
function stateOf(hasWords: boolean, isMade: boolean, hasChanged: boolean, isApproved: boolean): SceneState {
  if (!hasWords) return 'no-words';
  if (!isMade) return 'no-key-frames';
  if (hasChanged) return 'script-changed';
  return isApproved ? 'approved' : 'needs-review';
}

/** How each scene of the document stands against the storyboard shown (null: none yet), and the scenes of it that the script no longer has. */
export function sceneStates(
  { scenes, format }: ScriptNow,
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
    const changes = board === null || made === null || words.length === 0 ? [] : changesOf(scene, words, made, board.version, format);
    const approved = frames.filter((id) => approvals.has(id)).length;
    const isHere = (scope: string, target = ''): boolean => (scope === 'scene' && target === made?.answerSceneId) || (scope === 'frame' && frames.includes(target));
    return {
      sceneId: scene.id,
      state: stateOf(words.length > 0, made !== null, changes.length > 0, frames.length > 0 && approved === frames.length),
      changes,
      segments: words.length,
      made,
      frames,
      approved,
      notes: notes.filter(({ scope, target }) => isHere(scope, target)).length,
    };
  });
  return { scenes: statuses, removed };
}
