import type { StoryboardDoc, StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { firstSpokenLine } from '@/lib/storyboard-scenes';
import { sceneStates, scenesOfVersion, type SceneStatus } from '@/lib/version-scenes';
import type { LoadedBoard } from './loaded-board';
import { sceneLabel } from './scene-list';
import type { SceneView } from './storyboard-view';

/** The scenes of the script on the *Create* page, each with its scene in the storyboard. Pure. */

/** The storyboard or update whose pictures *Create* shows: the version shown in Review, or the newest one when that is an animated draft; null without any. */
export function keptStoryboard(versions: readonly StoryboardVersion[], shownVersionId: string | null): StoryboardVersion | null {
  const storyboards = versions.filter((version) => version.mode !== 'animated');
  return storyboards.find((version) => version.id === shownVersionId) ?? storyboards.at(-1) ?? null;
}

/** What the rows are held against: a loaded storyboard; `none`: there is none; `unknown`: it loads, cannot be read, or does not say which scenes it has. */
export type SceneBase = LoadedBoard | 'none' | 'unknown';

/** One scene of the script on the page. */
export interface CreateSceneRow {
  sceneId: string;
  number: number;
  /** 'Scene 3' for a blank title. */
  title: string;
  /** The first line that is spoken; '' without words. */
  first: string;
  /** Its scene in the storyboard; null: none was made from this scene, or it is not known. */
  made: SceneView | null;
  /** How it stands against the storyboard; null: not known. */
  status: SceneStatus | null;
}

/** The storyboard to hold the scenes against, null when there is none; `unknown` for one that does not say its scenes: else every scene would have no key frames. */
function boardOf(base: SceneBase): LoadedBoard | null | 'unknown' {
  if (base === 'none') return null;
  return base === 'unknown' || scenesOfVersion(base.version, base.project) === null ? 'unknown' : base;
}

/** `removed`: how many scenes of the storyboard the script no longer has. */
export function createSceneRows(
  scenes: readonly StoryboardScene[],
  base: SceneBase,
  marks: Pick<StoryboardDoc, 'notes' | 'approvals'>,
): { rows: CreateSceneRow[]; removed: number } {
  const board = boardOf(base);
  const states = board === 'unknown' ? null : sceneStates(scenes, board, marks);
  const views = board === 'unknown' || board === null ? [] : board.view.scenes;
  const rows = scenes.map((scene, index): CreateSceneRow => {
    const status = states?.scenes[index] ?? null;
    return {
      sceneId: scene.id,
      number: index + 1,
      title: sceneLabel(scene, index),
      first: firstSpokenLine(scene),
      made: views.find(({ sceneId }) => sceneId === status?.made?.answerSceneId) ?? null,
      status,
    };
  });
  return { rows, removed: states?.removed.length ?? 0 };
}
