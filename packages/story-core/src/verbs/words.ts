import type { ElementState } from '../types';
import { commitStill, requireStill, type StoryDraft } from './builder';

/**
 * Text that is typed in word by word. A step that shows a text with
 * `wordByWord` first shows it with no words, in a short silent interim
 * snapshot, then a second still types its words in and holds them while the
 * step's line is spoken.
 */
export interface WordByWordFields {
  /** Text elements this step shows are typed in word by word. */
  wordByWord?: boolean;
}

/** Seconds per word while typing, and the shortest and longest typing move. */
const SECONDS_PER_WORD = 0.28;
const MIN_SECONDS = 0.6;
const MAX_SECONDS = 4;
/** The empty text holds this long before the words come. */
export const EMPTY_HOLD_SECONDS = 0.3;

/** The text elements among `ids`. */
export function textIds(draft: StoryDraft, ids: readonly string[]): string[] {
  return ids.filter((id) => draft.elements.find((element) => element.id === id)?.content.kind === 'text');
}

/** States with each of `ids` showing no words yet. */
export function withoutWords(states: Record<string, ElementState>, ids: readonly string[]): Record<string, ElementState> {
  const next = { ...states };
  for (const id of ids) {
    const state = next[id];
    if (state) next[id] = { ...state, words: 0 };
  }
  return next;
}

/** A still that types the words of `ids` in, then holds while `line` is spoken. */
export function typeWords(draft: StoryDraft, ids: readonly string[], line: string, title: string): StoryDraft {
  const still = requireStill(draft, 'wordByWord');
  const states = { ...still.states };
  let count = 0;
  for (const id of ids) {
    const state = states[id];
    if (!state) continue;
    states[id] = { ...state, words: 1 };
    const content = draft.elements.find((element) => element.id === id)?.content;
    if (content?.kind === 'text') count += content.text.trim().split(/\s+/).length;
  }
  const seconds = Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, count * SECONDS_PER_WORD));
  return commitStill(draft, { title, line, states, camera: still.camera, move: { seconds, ease: 'linear', path: 'straight' } });
}
