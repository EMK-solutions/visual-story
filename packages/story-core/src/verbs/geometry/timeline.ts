import type { Size } from '../arrange';
import type { TrackPlan } from '../place-lead';
import { assertPercents, bodyIds, counted, equal, placeTracks, trackCells, type TrackRules } from '../place-tracks';
import type { PlaceBody } from '../place-types';
import type { LayoutGeometry, PlaceLink } from './types';

/**
 * The layout `timeline`: stops side by side on one line. The line runs from dot to dot,
 * which stand in the exact middle of their stops, so they are all at one height however
 * large a stop is. It grows with each stop that comes.
 */

const LEAST_STOPS = 2;
const MOST_STOPS = 7;
const RULES: TrackRules = { words: { in: 'a timeline', advice: 'fewer stops or shorter labels' }, isTiled: true, isFull: true };

function plan(body: PlaceBody): TrackPlan {
  const { items } = bodyIds(body);
  return { columns: body.widths ?? equal(items.length), rows: [1], slots: items.map((id, column) => ({ ids: [id], column, row: 0 })) };
}

function assert(body: PlaceBody): void {
  const { items } = bodyIds(body);
  if (items.length < LEAST_STOPS) throw new Error(`"place": a timeline needs at least ${LEAST_STOPS} stops, not ${items.length}`);
  if (items.length > MOST_STOPS) throw new Error(`"place": ${counted(items.length)} in ${RULES.words.in}: at most ${MOST_STOPS} stops. Use a grid, or fewer stops`);
  assertPercents('widths', body.widths, items.length);
}

/** The part of a stop that the line joins: its `dotId`, which every stop of a storyboard calls so. */
const dotOf = (stop: string): string => `${stop}-dot`;

function linksOf(body: PlaceBody): PlaceLink[] {
  const { items } = bodyIds(body);
  return items.slice(1).map((to, index) => ({ from: dotOf(items[index] as string), to: dotOf(to), arrow: 'none' }));
}

const cells = (body: PlaceBody, area: Size, unit: number): Record<string, Size> => trackCells(body, plan(body), area, unit, RULES);

export const TIMELINE: LayoutGeometry = {
  reads: ['items', 'widths'],
  needsMain: false,
  words: RULES.words,
  assert,
  place: (body, area, context) => ({ boxes: placeTracks(body, plan(body), area, context, RULES), links: linksOf(body) }),
  cells,
};
