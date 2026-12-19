import type { StoryboardScene } from '@/lib/storyboard-doc';
import { scenesFromScript } from '@/lib/storyboard-scenes';
import { fitScenes, type FittedScenes } from './scene-list';

export type ImportAnswer = { kind: 'cancelled' } | { kind: 'refused'; problems: string[] } | { kind: 'ok'; scenes: StoryboardScene[]; notices: string[] };

/** Reads script text into scenes that keep the ids of the current ones by position; asks first when scenes would be replaced. */
export function importScenes(text: string, current: readonly StoryboardScene[]): ImportAnswer {
  if (current.length > 0 && !window.confirm(`This replaces the ${current.length} scenes. Scene ids are kept by position.`)) return { kind: 'cancelled' };
  const fitted: FittedScenes = fitScenes(scenesFromScript(text, current.map((scene) => scene.id)));
  return fitted.problems.length > 0 ? { kind: 'refused', problems: fitted.problems } : { kind: 'ok', scenes: fitted.scenes, notices: fitted.notices };
}
