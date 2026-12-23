import type { ElementState } from '../types';

/**
 * D11: the move between two pictures with areas, timed as `place` times its settle: what leaves fades
 * first, what stays and changes its box moves after it, what enters comes last. The helpers' timing and
 * the model's own `timing` win over these windows.
 */

export const AREA_MOVE_WINDOWS = {
  leaving: { start: 0, end: 0.4 },
  moving: { start: 0.2, end: 1 },
  entering: { start: 0.5, end: 1 },
} as const;

/** An area's backdrop that changes its look (a new id, D12): the old one fades out while the new one fades in. */
export const BACKDROP_SWAP_WINDOWS = {
  leaving: { start: 0, end: 0.5 },
  entering: { start: 0.3, end: 0.8 },
} as const;

/** A new backdrop when the first cards on it come at once: it is there early, and the old one, which fades out longer, leaves no gap. */
export const FIRST_BACKDROP_WINDOW = { start: 0, end: 0.3 } as const;

/**
 * The lines of a diagram (P5.1): a line that loses an end retracts early in the move, a new line draws once its
 * ends have landed. The values of `RETRACT_WINDOW` and `DRAW_WINDOW` in `verbs/builder.ts`.
 */
export const LINE_WINDOWS = {
  leaving: { start: 0, end: 0.35 },
  entering: { start: 0.6, end: 1 },
} as const;

/** An element is seen above this opacity. */
const SEEN_OPACITY = 0.01;
/** A box that changes less than this (world units) on every side stays. */
const LEAST_CHANGE = 1;

const seen = (state: ElementState | undefined): boolean => state !== undefined && state.opacity > SEEN_OPACITY;

const boxChanged = (before: ElementState, after: ElementState): boolean =>
  (['x', 'y', 'width', 'height'] as const).some((key) => Math.abs(after[key] - before[key]) >= LEAST_CHANGE);

type Window = { start: number; end: number };

function windowOf(before: ElementState | undefined, after: ElementState | undefined, isInStep: boolean): Window | null {
  const wasSeen = seen(before);
  const isSeen = seen(after);
  if (wasSeen && !isSeen) return { ...AREA_MOVE_WINDOWS.leaving };
  if (!wasSeen && isSeen) return { ...AREA_MOVE_WINDOWS.entering };
  if (!isInStep && wasSeen && isSeen && before !== undefined && after !== undefined && boxChanged(before, after)) return { ...AREA_MOVE_WINDOWS.moving };
  return null;
}

/** The windows of the backdrops that change their id between two pictures, by area (`DrawnParts.backdrops` of each). */
export function backdropSwapTiming(before: Readonly<Record<string, string>>, after: Readonly<Record<string, string>>): Record<string, Window> {
  return Object.fromEntries(
    Object.entries(after).flatMap(([area, id]) => {
      const old = before[area];
      return old === undefined || old === id ? [] : [[old, { ...BACKDROP_SWAP_WINDOWS.leaving }], [id, { ...BACKDROP_SWAP_WINDOWS.entering }]];
    }),
  );
}

/**
 * D11: timing windows of the move between two area pictures. `isInStep`: the place the animation has changes its size in
 * the move, so what stays gets no window and moves with that place's edge instead of running over it.
 */
export function areaMoveTiming(
  before: Readonly<Record<string, ElementState>>,
  after: Readonly<Record<string, ElementState>>,
  { isInStep = false }: { isInStep?: boolean } = {},
): Record<string, Window> {
  const ids = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return Object.fromEntries(
    ids.flatMap((id) => {
      const window = windowOf(before[id], after[id], isInStep);
      return window === null ? [] : [[id, window]];
    }),
  );
}

/**
 * A `stagger` in a move that changes the size of the place the animation has: it often names only the cards that come,
 * and what it leaves out would fade through the whole move, under them. What leaves unnamed fades first as in D11, the
 * groups share the rest of the move, a part of a panel goes with its panel, and what comes unnamed comes last. What
 * stays gets no window, as without a stagger. `named`: the ids of the groups; `skipped`: what has a window of its own;
 * `grounds`: the areas' backdrops of the two pictures, which come before the cards that stand on them. When nothing
 * leaves unnamed, the groups keep their windows, and a new backdrop comes at the start (`FIRST_BACKDROP_WINDOW`).
 */
export function staggerAfterLeaving(
  windows: Readonly<Record<string, Window>>,
  { before, after, named, skipped, grounds, parentOf }: {
    before: Readonly<Record<string, ElementState>>;
    after: Readonly<Record<string, ElementState>>;
    named: ReadonlySet<string>;
    skipped: ReadonlySet<string>;
    grounds: { before: Readonly<Record<string, string>>; after: Readonly<Record<string, string>> };
    parentOf: (id: string) => string | undefined;
  },
): Record<string, Window> {
  const groupOf = (id: string): string | undefined => {
    const parent = parentOf(id);
    return parent === undefined || named.has(parent) ? parent : groupOf(parent);
  };
  const isGround = new Set([...Object.values(grounds.before), ...Object.values(grounds.after)]);
  const own = Object.fromEntries(
    Object.entries(windows).flatMap(([id, window]): Array<[string, Window]> => {
      if (named.has(id) || skipped.has(id) || !seen(before[id]) || !seen(after[id])) return [[id, window]];
      const group = windows[groupOf(id) ?? ''];
      return group === undefined ? [] : [[id, group]];
    }),
  );
  const unnamed = Object.entries(areaMoveTiming(before, after, { isInStep: true })).filter(([id]) => !named.has(id) && !skipped.has(id) && !isGround.has(id));
  if (!unnamed.some(([id]) => seen(before[id]) && groupOf(id) === undefined)) {
    const fresh = Object.values(grounds.after).filter((id) => !skipped.has(id) && !named.has(id) && !seen(before[id]) && seen(after[id]));
    const swapped = Object.fromEntries(Object.entries(backdropSwapTiming(grounds.before, grounds.after)).filter(([id]) => !skipped.has(id) && !named.has(id)));
    return { ...swapped, ...Object.fromEntries(fresh.map((id): [string, Window] => [id, { ...FIRST_BACKDROP_WINDOW }])), ...own };
  }
  const { end: gone } = AREA_MOVE_WINDOWS.leaving;
  const later = (share: number): number => Math.round((gone + (1 - gone) * share) * 1000) / 1000;
  const grouped = Object.fromEntries(Object.entries(own).map(([id, window]): [string, Window] => [id, named.has(groupOf(id) ?? id) ? { start: later(window.start), end: later(window.end) } : window]));
  const rest = unnamed.map(([id, window]): [string, Window] => [id, grouped[groupOf(id) ?? ''] ?? window]);
  const ground = Object.entries(areaMoveTiming(before, after, { isInStep: true }))
    .filter(([id]) => isGround.has(id) && !skipped.has(id))
    .map(([id, window]): [string, Window] => [id, seen(after[id]) ? { ...BACKDROP_SWAP_WINDOWS.entering } : window]);
  return { ...Object.fromEntries([...rest, ...ground]), ...grouped, ...backdropSwapTiming(grounds.before, grounds.after) };
}

/** The windows of the diagram lines that are seen on one side of the move only. */
export function lineTiming(before: Readonly<Record<string, ElementState>>, after: Readonly<Record<string, ElementState>>, lineIds: Iterable<string>): Record<string, Window> {
  return Object.fromEntries(
    [...new Set(lineIds)].flatMap((id): Array<[string, Window]> => {
      const wasSeen = seen(before[id]);
      const isSeen = seen(after[id]);
      if (isSeen && !wasSeen) return [[id, { ...LINE_WINDOWS.entering }]];
      if (wasSeen && !isSeen) return [[id, { ...LINE_WINDOWS.leaving }]];
      return [];
    }),
  );
}

/**
 * The windows of the diagram lines in a move with a `stagger` (whose groups do not name the lines): a line that enters
 * takes the later window of its two ends, so it draws with the end that arrives last; a line that leaves takes the
 * earlier one, so it is gone with the first end that goes. A line whose ends have no window keeps `LINE_WINDOWS`.
 */
export function staggeredLineTiming(
  before: Readonly<Record<string, ElementState>>,
  after: Readonly<Record<string, ElementState>>,
  lines: Readonly<Record<string, { fromId: string; toId: string }>>,
  ends: Readonly<Record<string, Window>>,
): Record<string, Window> {
  const plain = lineTiming(before, after, Object.keys(lines));
  return Object.fromEntries(
    Object.entries(plain).map(([id, window]): [string, Window] => {
      const line = lines[id];
      const own = [line && ends[line.fromId], line && ends[line.toId]].filter((each): each is Window => each !== undefined);
      if (own.length === 0) return [id, window];
      const isEntering = seen(after[id]);
      const later = (a: Window, b: Window): Window => (b.start > a.start || (b.start === a.start && b.end > a.end) ? b : a);
      const earlier = (a: Window, b: Window): Window => (later(a, b) === a ? b : a);
      const chosen = own.reduce(isEntering ? later : earlier);
      return [id, { start: chosen.start, end: chosen.end }];
    }),
  );
}

/** The title morph (P5.5): the old words fade out while the new ones fade in, in place. */
export const TEXT_SWAP_WINDOWS = {
  leaving: { start: 0, end: 0.5 },
  entering: { start: 0.3, end: 0.8 },
} as const;

/**
 * The windows of two versions of one text, one seen only before the move and one seen only after it. `baseOf`: the
 * text an id is a version of, undefined for an id that is none.
 */
export function textSwapTiming(
  before: Readonly<Record<string, ElementState>>,
  after: Readonly<Record<string, ElementState>>,
  baseOf: (id: string) => string | undefined,
): Record<string, Window> {
  const leaving = new Map<string, string>();
  for (const id of Object.keys(before)) {
    const base = baseOf(id);
    if (base !== undefined && seen(before[id]) && !seen(after[id])) leaving.set(base, id);
  }
  return Object.fromEntries(
    Object.keys(after).flatMap((id): Array<[string, Window]> => {
      const base = baseOf(id);
      const old = base === undefined ? undefined : leaving.get(base);
      if (old === undefined || !seen(after[id]) || seen(before[id])) return [];
      return [[old, { ...TEXT_SWAP_WINDOWS.leaving }], [id, { ...TEXT_SWAP_WINDOWS.entering }]];
    }),
  );
}
