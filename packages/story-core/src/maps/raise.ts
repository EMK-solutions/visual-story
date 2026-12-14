import type { ColorScale, Element, ElementState } from '../types';

/**
 * Countries that rise out of a tilted map. Heights are pixels of the frame, as seen from the
 * side, at every zoom. What a height says is the same for a whole map: nothing, all equally
 * high (`even`), or the country's number, in proportion and from 0 (`value`).
 */
export const RAISE = {
  /** The height of a country when heights say nothing. */
  even: 36,
  /** The height of the highest value of the map's scale. */
  most: 72,
  /** At most so many countries stand raised at once. More are too much to read. */
  countries: 5,
} as const;

/** Heights this close are the same, in pixels. */
const SAME = 0.01;

type States = Readonly<Record<string, ElementState>>;

/** The height of a value. Throws for a negative value or a scale that has no value above 0. */
export function raiseByValue({ max }: ColorScale, value: number): number {
  if (max <= 0) throw new Error(`a height by value needs a value above 0, and the highest of this map is ${max}`);
  if (value < 0) throw new Error(`a height starts from 0, and this value is ${value}`);
  return (RAISE.most * value) / max;
}

const isSame = (one: number, other: number): boolean => Math.abs(one - other) < SAME;

/** Ids of the countries of a map that stand raised in their place. */
export const raisedOn = (elements: readonly Element[], states: States, mapId: string): string[] =>
  elements.filter(({ id, parentId, content }) => content.kind === 'region' && parentId === mapId && (states[id]?.raise ?? 0) > 0 && states[id]?.detached !== true).map(({ id }) => id);

/** Whether the raised countries of a map stand as they do when all are equally high (`even`), or by their value. One country may do both. */
export function isRaiseBy(meaning: 'even' | 'value', elements: readonly Element[], states: States, mapId: string): boolean {
  const heights = raisedOn(elements, states, mapId).map((id) => ({ id, raise: states[id]?.raise ?? 0 }));
  if (meaning === 'even') return heights.every(({ raise }) => isSame(raise, RAISE.even));
  const map = elements.find(({ id }) => id === mapId)?.content;
  const scale = map?.kind === 'map' ? map.scale : undefined;
  return heights.every(({ id, raise }) => {
    const content = elements.find((each) => each.id === id)?.content;
    const value = content?.kind === 'region' ? content.value : undefined;
    return scale !== undefined && scale.max > 0 && value != null && value >= 0 && isSame(raise, raiseByValue(scale, value));
  });
}

/** What the heights on a map say. `mixed`: they do not all say the same. */
export function raiseMeaning(elements: readonly Element[], states: States, mapId: string): 'none' | 'even' | 'value' | 'mixed' {
  if (raisedOn(elements, states, mapId).length === 0) return 'none';
  return isRaiseBy('even', elements, states, mapId) ? 'even' : isRaiseBy('value', elements, states, mapId) ? 'value' : 'mixed';
}
