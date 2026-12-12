import { isStrokeContent } from '../kinds';
import { resolveWorldStates } from '../nesting';
import type { ElementState } from '../types';
import { commitStill, fullStates, requireStill, type StoryDraft } from './builder';

/**
 * The quiet first half of a move: elements that will leave fade where they stand,
 * as an interim snapshot with no line of its own, before the main move starts.
 * The audience sees what stays (the icons, the focused card) before it moves.
 */
export interface FadeFirstFields {
  /** Fade the leaving elements in place as an interim snapshot first, then make the move. */
  fadeFirst?: boolean;
}

/** How long the fade takes, and how long the faded picture holds before the move. */
export const FADE_FIRST_SECONDS = 0.6;
export const FADE_FIRST_HOLD_SECONDS = 0.4;
const VISIBLE = 0.01;

/**
 * Commit an interim still in which `fading` fade out in place. Parts of a
 * composite get their world box (a verb's states for children are detached),
 * so they fade where they stand. `detach` are parts that leave their composite
 * here and stay visible where they stand. `pace`: a shorter fade for a step that has to hurry.
 */
export function fadeFirst(
  draft: StoryDraft,
  fading: readonly string[],
  title: string,
  detach: readonly string[] = [],
  pace: { seconds: number; hold: number } = { seconds: FADE_FIRST_SECONDS, hold: FADE_FIRST_HOLD_SECONDS },
): StoryDraft {
  const still = requireStill(draft, 'fadeFirst');
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  const states: Record<string, ElementState> = { ...still.states };
  for (const id of fading) {
    const box = world[id];
    if (box && box.opacity > VISIBLE) states[id] = { ...box, opacity: 0 };
  }
  for (const id of detach) {
    const box = world[id];
    if (box) states[id] = { ...box, detached: true };
  }
  return commitStill(draft, {
    title: `${title} · fade`,
    line: '',
    hold: pace.hold,
    kind: 'interim',
    states,
    camera: still.camera,
    move: { seconds: pace.seconds, ease: 'settle', path: 'straight' },
  });
}

/** Top-level, visible, non-stroke elements except `stay` and their composites: what a focus or zoom leaves behind. */
export function othersOnScreen(draft: StoryDraft, stay: readonly string[]): string[] {
  const still = requireStill(draft, 'fadeFirst');
  const kept = new Set(stay);
  for (const id of stay) {
    let parent = draft.elements.find((element) => element.id === id)?.parentId;
    while (parent != null) {
      kept.add(parent);
      const parentId: string = parent;
      parent = draft.elements.find((element) => element.id === parentId)?.parentId;
    }
  }
  return draft.elements
    .filter((element) => element.parentId == null && !kept.has(element.id) && !isStrokeContent(element.content))
    .filter((element) => (still.states[element.id]?.opacity ?? 0) > VISIBLE)
    .map((element) => element.id);
}
