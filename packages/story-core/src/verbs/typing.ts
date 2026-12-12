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

/** The elements, and the words of those that are words without a card (`variant: 'text'`). */
const withWords = (draft: StoryDraft, ids: readonly string[]): string[] =>
  ids.flatMap((id) => {
    const content = draft.elements.find((element) => element.id === id)?.content;
    return content?.kind === 'card' && content.variant === 'text' ? [id, ...[content.titleId, content.captionId].flatMap((part) => part ?? [])] : [id];
  });

/** The last still with the texts among `ids` that follow their composite marked to be typed in. A verb writes no state for those. */
export function typedInside(draft: StoryDraft, ids: readonly string[], typing: boolean | undefined): StoryDraft {
  const last = draft.snapshots.at(-1);
  const texts = typing && last ? textIds(draft, withWords(draft, ids)).filter((id) => last.states[id] && !last.states[id]?.detached) : [];
  if (!last || texts.length === 0) return draft;
  return { ...draft, snapshots: [...draft.snapshots.slice(0, -1), { ...last, states: withTyping(draft, last.states, texts, typing) }] };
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
