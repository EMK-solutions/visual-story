import type { StoryboardScene } from '@/lib/storyboard-doc';
import { oneLine, sceneStats, scenesFromScript } from '@/lib/storyboard-scenes';
import { fitScenes, plural, type FittedScenes } from './scene-list';

export type ImportAnswer = { kind: 'cancelled' } | { kind: 'refused'; problems: string[] } | { kind: 'ok'; scenes: StoryboardScene[]; notices: string[] };

export interface ImportOptions {
  isConfirmed?: boolean;
  /** Another story: its scenes have no layout of their own. */
  isNewStory?: boolean;
}

const KEPT_LAYOUTS = 'A scene keeps its layout when its words or its title are the same as before. If the number of scenes is the same too, the other scenes keep the layout of their place.';
const LOST_LAYOUTS = 'The layouts of the scenes are removed.';

/** True when nothing would be replaced or the author agrees. Layouts are named only when a scene has one of its own. */
export function confirmReplace(current: readonly StoryboardScene[], { isNewStory = false }: Pick<ImportOptions, 'isNewStory'> = {}): boolean {
  if (current.length === 0) return true;
  const layouts = current.some(({ staging }) => staging !== undefined) ? ` ${isNewStory ? LOST_LAYOUTS : KEPT_LAYOUTS}` : '';
  return window.confirm(`This replaces the ${plural(current.length, 'scene')}. Scene ids are kept by position.${layouts}`);
}

/** A title made for a scene without one says only its place. */
const NUMBERED = /^Scene \d+$/;
const wordsOf = (scene: StoryboardScene): string => sceneStats(scene).segments.join('\n');
const titleOf = ({ title }: StoryboardScene): string => (NUMBERED.test(oneLine(title)) ? '' : oneLine(title));

/** Whether a scene of the script was this one of the current scenes. */
type Rule = (scene: StoryboardScene, before: StoryboardScene) => boolean;
const hasSameWords: Rule = (scene, before) => wordsOf(scene) !== '' && wordsOf(scene) === wordsOf(before);
const hasSameTitle: Rule = (scene, before) => titleOf(scene) !== '' && titleOf(scene) === titleOf(before);
/** One after the other over all scenes. The first: of two scenes with the same words, the one with the same title. */
const RULES: readonly Rule[] = [(...args) => hasSameWords(...args) && hasSameTitle(...args), hasSameWords, hasSameTitle];

/** The scenes with the layouts of the current ones, each given once: by words, then by title, then, when there are as many scenes as before, by position. */
function withLayouts(scenes: readonly StoryboardScene[], current: readonly StoryboardScene[]): StoryboardScene[] {
  const found = new Map<StoryboardScene, StoryboardScene>();
  const given = new Set<StoryboardScene>();
  const give = (scene: StoryboardScene, before: StoryboardScene | undefined): void => {
    if (before === undefined || given.has(before)) return;
    found.set(scene, before);
    given.add(before);
  };
  const left = (): StoryboardScene[] => scenes.filter((scene) => !found.has(scene));
  for (const fits of RULES) for (const scene of left()) give(scene, current.find((before) => !given.has(before) && fits(scene, before)));
  if (scenes.length === current.length) for (const scene of left()) give(scene, current[scenes.indexOf(scene)]);
  return scenes.map((scene) => {
    const staging = found.get(scene)?.staging;
    return staging === undefined ? scene : { ...scene, staging };
  });
}

/** Reads script text into scenes that keep the ids of the current ones by position and their layouts by words, title or position; asks first when scenes would be replaced. */
export function importScenes(text: string, current: readonly StoryboardScene[], options: ImportOptions = {}): ImportAnswer {
  if (options.isConfirmed !== true && !confirmReplace(current, options)) return { kind: 'cancelled' };
  const fitted: FittedScenes = fitScenes(scenesFromScript(text, current.map((scene) => scene.id)));
  if (fitted.problems.length > 0) return { kind: 'refused', problems: fitted.problems };
  const scenes = options.isNewStory === true ? fitted.scenes : withLayouts(fitted.scenes, current);
  return { kind: 'ok', scenes, notices: fitted.notices };
}
