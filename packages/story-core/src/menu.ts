import { easeProgress } from './interpolate';
import type { MenuChoice, Scene, Story, StoryMenu, TransitionEase } from './types';

/** Opacity for one element when a last-frame menu choice is showing. Triggers keep their authored opacity. */
export function menuOpacity(menu: StoryMenu, choiceId: string, elementId: string, authored: number): number {
  const selected =
    menu.choices.find((choice) => choice.id === choiceId) ??
    menu.choices.find((choice) => choice.id === menu.defaultChoiceId);
  if (!selected) return authored;
  if (selected.panelIds.includes(elementId)) return 1;
  const isPanel = menu.choices.some((choice) => choice.panelIds.includes(elementId));
  return isPanel ? 0 : authored;
}

export function choiceForTrigger(menu: StoryMenu, elementId: string) {
  return menu.choices.find((choice) => choice.triggerIds.includes(elementId));
}

/** Still a rearrange choice shows when leaving `fromSnapshotId`. */
export function choiceSnapshot(choice: MenuChoice, fromSnapshotId?: string): string | undefined {
  if (fromSnapshotId && choice.targets?.[fromSnapshotId]) return choice.targets[fromSnapshotId];
  return choice.snapshotId;
}

/**
 * Menu for one scene. The scene's own menu wins. Otherwise the story menu
 * applies when this scene's beats include that menu's still.
 */
export function sceneMenu(story: Story, scene: Scene): StoryMenu | undefined {
  if (scene.menu) return scene.menu;
  const fallback = story.menu;
  if (!fallback) return undefined;
  const holdsMenu = scene.beats.some((beat) => beat.snapshotId === fallback.snapshotId);
  return holdsMenu ? fallback : undefined;
}

/** Menu whose still is `snapshotId`, if that still belongs to a scene. */
export function menuForSnapshot(story: Story, snapshotId: string): StoryMenu | undefined {
  for (const sceneId of story.sceneIds) {
    const scene = story.scenes[sceneId];
    if (!scene) continue;
    const menu = sceneMenu(story, scene);
    if (menu?.snapshotId === snapshotId) return menu;
  }
  return undefined;
}

/** Ease and duration for a panel swap: the transition that arrives on the menu still. */
export function menuSwapMotion(story: Story, menu: StoryMenu): { ease: TransitionEase; durationSeconds: number } {
  const arrival = [...story.transitions].reverse().find((item) => item.toSnapshotId === menu.snapshotId);
  const durationSeconds = arrival && arrival.durationSeconds > 0 ? arrival.durationSeconds : 0.45;
  return { ease: arrival?.ease ?? 'settle', durationSeconds };
}

/** Panel opacity while a choice swap is in progress. Triggers stay on the authored opacity. */
export function blendedMenuOpacity(
  menu: StoryMenu,
  fromChoiceId: string,
  toChoiceId: string,
  elementId: string,
  authored: number,
  progress: number,
  ease: TransitionEase,
): number {
  const from = menuOpacity(menu, fromChoiceId, elementId, authored);
  const to = menuOpacity(menu, toChoiceId, elementId, authored);
  const t = easeProgress(ease, progress);
  return from + (to - from) * t;
}
