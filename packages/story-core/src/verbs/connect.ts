import { resolveWorldStates } from '../nesting';
import type { TransitionEase } from '../types';
import { commitStill, fullStates, requireElement, requireStill, type StoryDraft } from './builder';
import { stillTitle } from './common';

/**
 * Lines draw on between elements already on screen, together, while nothing
 * moves. A connector named in a `connect` step waits until that step; any other
 * connector is drawn as soon as both its ends show.
 */
export interface ConnectStep {
  /** Connector ids, drawn in this beat. */
  links: string[];
  line: string;
  title?: string;
  seconds?: number;
  ease?: TransitionEase;
}

const VISIBLE = 0.01;

export function connect(draft: StoryDraft, step: ConnectStep): StoryDraft {
  const still = requireStill(draft, 'connect');
  if (step.links.length === 0) throw new Error('"connect" needs at least one connector in "links"');
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  const held = new Set(draft.held);
  for (const id of step.links) {
    const { content } = requireElement(draft, id);
    if (content.kind !== 'connector') throw new Error(`"connect": "${id}" is a ${content.kind}, not a connector`);
    if (!held.has(id)) throw new Error(`"connect": "${id}" is already drawn by an earlier step`);
    for (const end of [content.fromId, content.toId]) {
      if ((world[end]?.opacity ?? 0) <= VISIBLE) throw new Error(`"connect": "${id}" joins "${end}", which is not on screen`);
    }
    held.delete(id);
  }
  return commitStill(
    { ...draft, held },
    {
      title: stillTitle(draft, step.links, draft.title, step.title),
      line: step.line,
      states: still.states,
      camera: still.camera,
      move: { seconds: step.seconds ?? 1, ease: step.ease ?? 'settle', path: 'straight' },
    },
  );
}
