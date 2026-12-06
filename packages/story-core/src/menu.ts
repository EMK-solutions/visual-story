import type { StoryMenu } from './types';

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
