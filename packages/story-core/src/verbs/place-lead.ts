import type { PlaceBody } from './place-types';

/**
 * One item of a picture drawn larger than its peers (`bigger`). Its column and its row
 * get that much more of the room, and every item is measured as if its cell were of the
 * ordinary size. So all keep one natural shape and one scale, and the one drawn larger
 * fits by the same measure.
 */

/** How much larger, first what is asked for. Where the peers could not be read any more, it takes less. */
export const LEADS: readonly number[] = [1.5, 1.35, 1.2];

/** One cell of the track grid: a single element, or a stack of them. */
export interface Slot {
  ids: readonly string[];
  column: number;
  row: number;
  /** The columns of its own row, when the rows do not share theirs. */
  own?: readonly number[];
}

export interface TrackPlan {
  columns: readonly number[];
  rows: readonly number[];
  slots: Slot[];
  /** The columns keep their width with `bigger`: the larger item fits its own, and the others get smaller. */
  isFixed?: true;
}

/** Tracks with the room the larger item takes. */
export interface LedPlan extends TrackPlan {
  /** How much more width than an ordinary one a cell has, or its larger item needs. */
  across: (slot: Slot) => number;
  /** The same for the height. */
  down: (slot: Slot) => number;
  /** How much larger an item is than its peers. */
  by: (id: string) => number;
  /** The tracks without it. Items whose tracks are alike there share one scale. */
  plain: TrackPlan;
}

const grownAt = (tracks: readonly number[], index: number, by: number): number[] => tracks.map((track, at) => (at === index ? track * by : track));

/** `factor`: how much larger the item of `bigger` is. */
export function ledPlan(plan: TrackPlan, { layout, main, bigger }: PlaceBody, factor: number): LedPlan {
  const lead = bigger === undefined ? undefined : plan.slots.find(({ ids }) => ids.includes(bigger));
  if (!lead) return { ...plan, plain: plan, across: () => 1, down: () => 1, by: () => 1 };
  const isStack = lead.ids.length > 1;
  // The list of a sidebar has most of the width already.
  const isWidened = !plan.isFixed && !(layout === 'sidebar' && bigger !== main);
  const sharesRow = (slot: Slot): boolean => slot.row === lead.row && plan.rows.length > 1;
  const sharesColumn = (slot: Slot): boolean => slot.column === lead.column && (lead.own ? slot.row === lead.row : true);
  return {
    plain: plan,
    columns: isWidened && !lead.own ? grownAt(plan.columns, lead.column, factor) : plan.columns,
    rows: isStack ? plan.rows : grownAt(plan.rows, lead.row, factor),
    slots: plan.slots.map((slot) => (lead.own && slot.row === lead.row ? { ...slot, own: grownAt(lead.own, lead.column, factor) } : slot)),
    across: (slot) => (sharesColumn(slot) ? factor : 1),
    down: (slot) => (!isStack && (sharesRow(slot) || sharesColumn(slot)) && slot.row === lead.row ? factor : 1),
    by: (id) => (id === bigger ? factor : 1),
  };
}
