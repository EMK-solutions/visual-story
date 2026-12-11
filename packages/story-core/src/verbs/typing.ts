import type { ElementState } from '../types';
import type { StoryDraft } from './builder';

/** A text this step shows is typed in, letter by letter, while the step's line is spoken. */
export interface TypingFields {
  typing?: boolean;
}

/** The text elements among `ids`. */
export function textIds(draft: StoryDraft, ids: readonly string[]): string[] {
  return ids.filter((id) => draft.elements.find((element) => element.id === id)?.content.kind === 'text');
}

/** States with the texts among `ids` marked to be typed in, when `typing` is set. */
export function withTyping(
  draft: StoryDraft,
  states: Record<string, ElementState>,
  ids: readonly string[],
  typing: boolean | undefined,
): Record<string, ElementState> {
  if (!typing) return states;
  const next = { ...states };
  for (const id of textIds(draft, ids)) {
    const state = next[id];
    if (state) next[id] = { ...state, typing: true };
  }
  return next;
}
