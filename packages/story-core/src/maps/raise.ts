import type { Element, ElementState } from '../types';

/**
 * Countries that rise out of a tilted map. Heights are pixels of the frame, as seen from the
 * side, at every zoom. All raised countries of a map are equally high: a height says nothing
 * but "this one". Differences between countries are for their colours and figures.
 */
export const RAISE = {
  /** The height of a raised country when its map names none (`raiseHeight`). */
  usual: 18,
  /** The least and the most that a map can name. */
  least: 6,
  most: 72,
  /** At most so many countries stand raised at once. More are too much to read. */
  countries: 5,
} as const;

/** Heights this close are the same, in pixels. */
const SAME = 0.01;

type States = Readonly<Record<string, ElementState>>;

/** How high the raised countries of a map stand. */
export function raiseHeight(elements: readonly Element[], mapId: string): number {
  const content = elements.find(({ id }) => id === mapId)?.content;
  return (content?.kind === 'map' ? content.raiseHeight : undefined) ?? RAISE.usual;
}

/** Ids of the countries of a map that stand raised in their place. */
export const raisedOn = (elements: readonly Element[], states: States, mapId: string): string[] =>
  elements.filter(({ id, parentId, content }) => content.kind === 'map-region' && parentId === mapId && (states[id]?.raise ?? 0) > 0 && states[id]?.detached !== true).map(({ id }) => id);

/** Whether every raised country of a map is as high as the map says. */
export const isRaisedEvenly = (elements: readonly Element[], states: States, mapId: string): boolean =>
  raisedOn(elements, states, mapId).every((id) => Math.abs((states[id]?.raise ?? 0) - raiseHeight(elements, mapId)) < SAME);
