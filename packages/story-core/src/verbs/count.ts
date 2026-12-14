import { resolveWorldStates } from '../nesting';
import type { TransitionEase } from '../types';
import { commitStill, fullStates, requireElement, requireStill, type StoryDraft } from './builder';
import { stillTitle } from './common';

/**
 * Numbers change in place: each named `stat` counts from the number it shows now
 * to its new value, together, while nothing moves.
 */
export interface CountStep {
  /** New value per stat id. Stats may sit inside a group. */
  values: Record<string, number>;
  line: string;
  title?: string;
  seconds?: number;
  ease?: TransitionEase;
}

const VISIBLE = 0.01;

/** Every id is a number on screen, and has a new value. */
export function assertCounted(draft: StoryDraft, values: Readonly<Record<string, number>>, verb: string): void {
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  for (const [id, value] of Object.entries(values)) {
    const element = requireElement(draft, id);
    if (element.content.kind !== 'stat') throw new Error(`"${verb}": "${id}" is a ${element.content.kind}, not a stat`);
    const box = world[id];
    if (!box || box.opacity <= VISIBLE) throw new Error(`"${verb}": "${id}" is not on screen`);
    if (value == null || !Number.isFinite(value)) throw new Error(`"${verb}": the value for "${id}" is not a number`);
  }
}

export function count(draft: StoryDraft, step: CountStep): StoryDraft {
  const still = requireStill(draft, 'count');
  const ids = Object.keys(step.values);
  if (ids.length === 0) throw new Error('"count" needs at least one stat in "values"');
  assertCounted(draft, step.values, 'count');
  return commitStill(
    { ...draft, values: { ...draft.values, ...step.values } },
    {
      title: stillTitle(draft, ids, draft.title, step.title),
      line: step.line,
      states: still.states,
      camera: still.camera,
      move: { seconds: step.seconds ?? 2, ease: step.ease ?? 'arrive', path: 'straight' },
    },
  );
}
