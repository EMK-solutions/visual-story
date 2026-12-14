import { resolveWorldStates } from '../nesting';
import type { ElementState, TimingWindow } from '../types';
import { center } from './arrange';
import { fullStates, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { naturalSize } from './children';
import { isSamePlace } from './map-return';

/**
 * What stands beside a map changes in the same move as the map: one card goes, and the next one
 * comes in its place. So the card of a country is there when the map arrives at the country.
 */
export interface ExchangeFields {
  /** Elements that others take the place of, by what comes: `{ "card-fr": "card-pl" }` puts the card of Poland where that of France was. */
  replace?: Record<string, string>;
}

/**
 * Of two cards of one size the new one is nearly there before the other is gone: the paper stays,
 * and only the words change. Two of different sizes, or words without paper, would look like a
 * ghost, so one goes before the other comes.
 */
const OVER_EACH_OTHER = { comes: { start: 0.15, end: 0.45, only: 'opacity' }, goes: { start: 0.35, end: 0.6, only: 'opacity' } } as const;
const ONE_BY_ONE = { goes: { start: 0, end: 0.35, only: 'opacity' }, comes: { start: 0.4, end: 0.75, only: 'opacity' } } as const;
const VISIBLE = 0.01;

export interface Exchange {
  states: Record<string, ElementState>;
  /** Where those that come wait on the still before. */
  park: Record<string, ElementState>;
  timing: Record<string, TimingWindow>;
}

export function exchanged(draft: StoryDraft, replace: Readonly<Record<string, string>> | undefined, verb: string): Exchange {
  const still = requireStill(draft, verb);
  const pairs = Object.entries(replace ?? {});
  const coming = pairs.map(([, next]) => next);
  if (new Set([...coming, ...Object.keys(replace ?? {})]).size !== pairs.length * 2) throw new Error(`"${verb}": "replace" names an element twice`);
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  for (const id of [...Object.keys(replace ?? {}), ...coming]) {
    const { content, parentId } = requireElement(draft, id);
    if (parentId !== undefined) throw new Error(`"${verb}": "${id}" is a part of "${parentId}"; only an element on its own can be in "replace"`);
    if (content.kind === 'map' || content.kind === 'connector' || content.kind === 'path') throw new Error(`"${verb}": "${id}" is a ${content.kind}, and cannot be in "replace"`);
  }
  const next = Object.fromEntries(
    pairs.map(([out, id]): [string, ElementState] => {
      if (!isVisible(still, out)) throw new Error(`"${verb}": "${out}" in "replace" is not on screen`);
      if ((world[id]?.opacity ?? 0) > VISIBLE) throw new Error(`"${verb}": "${id}" in "replace" is on screen already`);
      return [id, placeOf(draft, out, still.states[out] as ElementState, id)];
    }),
  );
  return {
    states: { ...Object.fromEntries(pairs.map(([out]) => [out, { ...(still.states[out] as ElementState), opacity: 0 }])), ...next },
    park: Object.fromEntries(Object.entries(next).map(([id, state]) => [id, { ...state, opacity: 0 }])),
    timing: Object.fromEntries(
      pairs.flatMap(([out, id]): Array<[string, TimingWindow]> => {
        const isOnPaper = [out, id].every((each) => requireElement(draft, each).content.kind !== 'text');
        const { goes, comes } = isOnPaper && isSamePlace(still.states[out] as ElementState, next[id] as ElementState) ? OVER_EACH_OTHER : ONE_BY_ONE;
        return [[out, goes], [id, comes]];
      }),
    ),
  };
}

/** The place for what comes: as large in proportion as what goes, at most as wide, and on its middle. A text that starts at the left keeps its left edge. */
function placeOf(draft: StoryDraft, out: string, box: ElementState, id: string): ElementState {
  const [was, is] = [out, id].map((each) => requireElement(draft, each));
  const [before, after] = [naturalSize(was!, draft.elements), naturalSize(is!, draft.elements)];
  const isText = was!.content.kind === 'text' && is!.content.kind === 'text';
  const scale = isText ? box.height / before.height : Math.min(box.width / after.width, box.height / before.height);
  const [width, height] = [after.width * scale, after.height * scale];
  const middle = center(box);
  const isLeft = isText && is!.content.kind === 'text' && is!.content.align === 'left';
  return { x: isLeft ? box.x : middle.x - width / 2, y: middle.y - height / 2, width, height, opacity: 1 };
}
