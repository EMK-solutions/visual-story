import type { StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { sceneStats } from '@/lib/storyboard-scenes';
import { sceneLabel } from './scene-list';
import type { SceneView, StoryboardView } from './storyboard-view';

/** The scenes of the script on the *Create* page, each with its scene in the storyboard. Pure. */

/** The storyboard or update whose pictures *Create* shows: the version shown in Review, or the newest one when that is an animated draft; null without any. */
export function keptStoryboard(versions: readonly StoryboardVersion[], shownVersionId: string | null): StoryboardVersion | null {
  const storyboards = versions.filter((version) => version.mode !== 'animated');
  return storyboards.find((version) => version.id === shownVersionId) ?? storyboards.at(-1) ?? null;
}

/** One scene of the script on the page. */
export interface CreateSceneRow {
  sceneId: string;
  number: number;
  /** 'Scene 3' for a blank title. */
  title: string;
  /** The first line of its words; '' without words. */
  first: string;
  /** Its scene in the storyboard; null: none was made from this scene. */
  made: SceneView | null;
}

const wordsOf = (scene: StoryboardScene): string => sceneStats(scene).segments.join(' ');
const wordsMade = (scene: SceneView): string => scene.frames.flatMap((frame) => frame.segments.map((segment) => segment.text)).join(' ');
/** Words and title as one text; '' without words. */
const bothOf = (words: string, title: string): string => (words === '' ? '' : `${title.trim()}\n${words}`);

/** Scene id to its scene in the storyboard: first all with the same words and title, then among those left the same words, then the same title. Each scene of the storyboard at most once, in order. */
function matchScenes(scenes: readonly StoryboardScene[], view: StoryboardView): ReadonlyMap<string, SceneView> {
  const matched = new Map<string, SceneView>();
  const taken = new Set<string>();
  const match = (textOf: (scene: StoryboardScene) => string, textMade: (made: SceneView) => string) => {
    const left = view.scenes.map((made) => ({ made, text: textMade(made) }));
    for (const scene of scenes) {
      const text = matched.has(scene.id) ? '' : textOf(scene);
      const found = text === '' ? undefined : left.find((one) => one.text === text && !taken.has(one.made.sceneId));
      if (found === undefined) continue;
      matched.set(scene.id, found.made);
      taken.add(found.made.sceneId);
    }
  };
  match(
    (scene) => bothOf(wordsOf(scene), scene.title),
    (made) => bothOf(wordsMade(made), made.title),
  );
  match(wordsOf, wordsMade);
  match(
    (scene) => scene.title.trim(),
    (made) => made.title.trim(),
  );
  return matched;
}

export function createSceneRows(scenes: readonly StoryboardScene[], view: StoryboardView | null): CreateSceneRow[] {
  const made = view === null ? null : matchScenes(scenes, view);
  return scenes.map((scene, index) => ({
    sceneId: scene.id,
    number: index + 1,
    title: sceneLabel(scene, index),
    first: scene.speech.trim().split(/[\r\n]/, 1)[0]?.trimEnd() ?? '',
    made: made?.get(scene.id) ?? null,
  }));
}
