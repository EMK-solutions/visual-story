import type { StoryboardScene } from '@/lib/storyboard-doc';
import { scenesFromScript } from '@/lib/storyboard-scenes';
import { fitScenes, plural, type FittedScenes } from './scene-list';

export type ImportAnswer = { kind: 'cancelled' } | { kind: 'refused'; problems: string[] } | { kind: 'ok'; scenes: StoryboardScene[]; notices: string[] };

/** True when nothing would be replaced or the author agrees. */
export function confirmReplace(current: readonly StoryboardScene[]): boolean {
  return current.length === 0 || window.confirm(`This replaces the ${plural(current.length, 'scene')}. Scene ids are kept by position.`);
}

export interface ImportOptions {
  isConfirmed?: boolean;
  /** Another story: its scenes have no layout of their own. */
  isNewStory?: boolean;
}

/** The scenes with the layouts of the current ones, by position. */
function withLayouts(scenes: readonly StoryboardScene[], current: readonly StoryboardScene[]): StoryboardScene[] {
  return scenes.map((scene, index) => {
    const staging = current[index]?.staging;
    return staging === undefined ? scene : { ...scene, staging };
  });
}

/** Reads script text into scenes that keep the ids and layouts of the current ones by position; asks first when scenes would be replaced. */
export function importScenes(text: string, current: readonly StoryboardScene[], options: ImportOptions = {}): ImportAnswer {
  if (options.isConfirmed !== true && !confirmReplace(current)) return { kind: 'cancelled' };
  const fitted: FittedScenes = fitScenes(scenesFromScript(text, current.map((scene) => scene.id)));
  if (fitted.problems.length > 0) return { kind: 'refused', problems: fitted.problems };
  const scenes = options.isNewStory === true ? fitted.scenes : withLayouts(fitted.scenes, current);
  return { kind: 'ok', scenes, notices: fitted.notices };
}
