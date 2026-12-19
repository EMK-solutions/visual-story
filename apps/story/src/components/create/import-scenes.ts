import type { StoryboardScene } from '@/lib/storyboard-doc';
import { scenesFromScript } from '@/lib/storyboard-scenes';
import { fitScenes, plural, type FittedScenes } from './scene-list';

export type ImportAnswer = { kind: 'cancelled' } | { kind: 'refused'; problems: string[] } | { kind: 'ok'; scenes: StoryboardScene[]; notices: string[] };

/** True when nothing would be replaced or the author agrees. */
export function confirmReplace(current: readonly StoryboardScene[]): boolean {
  return current.length === 0 || window.confirm(`This replaces the ${plural(current.length, 'scene')}. Scene ids are kept by position.`);
}

/** Reads script text into scenes that keep the ids of the current ones by position; asks first when scenes would be replaced. */
export function importScenes(text: string, current: readonly StoryboardScene[], options: { isConfirmed?: boolean } = {}): ImportAnswer {
  if (options.isConfirmed !== true && !confirmReplace(current)) return { kind: 'cancelled' };
  const fitted: FittedScenes = fitScenes(scenesFromScript(text, current.map((scene) => scene.id)));
  return fitted.problems.length > 0 ? { kind: 'refused', problems: fitted.problems } : { kind: 'ok', scenes: fitted.scenes, notices: fitted.notices };
}
