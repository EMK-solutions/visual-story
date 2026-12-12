import type { ElementState } from '../../types';
import type { Box } from '../arrange';
import type { TrackPlan } from '../place-lead';
import { assertPercents, bodyIds, equal, placeTracks, trackCells, type GeometryContext, type TrackRules } from '../place-tracks';
import type { PlaceBody } from '../place-types';
import type { LayoutGeometry, PlaceLink } from './types';

/**
 * Steps in a row (`across`) or one under another (`down`), with an arrow from each to the
 * next. Across: one track per step, the shares from `widths`. Down: one stack of steps as
 * wide as the widest, in the first of two tracks; the second stays empty. Steps of unequal
 * width, as texts are, stand on one middle line, so the arrows go straight down.
 */

/** Space between steps, in design pixels: room for an arrow. */
const GAP = { across: 110, down: 72 } as const;
/** Space between steps one under another when the room is tight. */
const TIGHT_GAP = 50;
const MIN_STEPS = 2;
/** `widths` of a stack: the list, and the empty side. */
const SIDES = 2;

/** Across, every step has a cell of its own. */
const ACROSS_RULES: TrackRules = { words: { in: 'a sequence', advice: 'direction: down or a grid' }, isTiled: true, isFull: true, isRow: true, gap: GAP };
const DOWN_RULES: TrackRules = { isTiled: true, gap: GAP, words: { in: 'a sequence', advice: 'a grid, or fewer steps' }, isStacked: () => true, stackGap: { min: TIGHT_GAP, max: GAP.down } };

const isDown = ({ direction }: PlaceBody): boolean => direction === 'down';
const rulesOf = (body: PlaceBody): TrackRules => (isDown(body) ? DOWN_RULES : ACROSS_RULES);

function plan(body: PlaceBody): TrackPlan {
  const { items } = bodyIds(body);
  if (isDown(body)) return { columns: body.widths ?? [1], rows: [1], slots: [{ ids: items, column: 0, row: 0 }] };
  return { columns: body.widths ?? equal(items.length), rows: [1], slots: items.map((id, column) => ({ ids: [id], column, row: 0 })) };
}

/** The boxes on the middle line of the widest. */
function onOneLine(boxes: Readonly<Record<string, ElementState>>): Record<string, ElementState> {
  const widest = Object.values(boxes).reduce<ElementState | undefined>((best, box) => (best && best.width >= box.width ? best : box), undefined);
  if (!widest) return boxes;
  const middle = widest.x + widest.width / 2;
  return Object.fromEntries(Object.entries(boxes).map(([id, box]) => [id, { ...box, x: middle - box.width / 2 }]));
}

function boxesOf(body: PlaceBody, area: Box, context: GeometryContext): Record<string, ElementState> {
  const boxes = placeTracks(body, plan(body), area, context, rulesOf(body));
  return isDown(body) ? onOneLine(boxes) : boxes;
}

function assert(body: PlaceBody): void {
  const { items } = bodyIds(body);
  if (items.length < MIN_STEPS) throw new Error(`"place": the layout "sequence" needs at least ${MIN_STEPS} items, not ${items.length}`);
  assertPercents('widths', body.widths, isDown(body) ? SIDES : items.length);
}

/** An arrow from each step to the next. */
function linksOf(body: PlaceBody): PlaceLink[] {
  const { items } = bodyIds(body);
  if (body.connect === false) return [];
  return items.slice(1).map((to, index) => ({ from: items[index] as string, to, arrow: 'end' }));
}

export const SEQUENCE: LayoutGeometry = {
  reads: ['items', 'widths', 'direction', 'connect'],
  needsMain: false,
  words: ACROSS_RULES.words,
  assert,
  place: (body, area, context) => ({ boxes: boxesOf(body, area, context), links: linksOf(body) }),
  cells: (body, area, unit) => trackCells(body, plan(body), area, unit, rulesOf(body)),
};
