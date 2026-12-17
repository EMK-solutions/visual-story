import type { ElementState } from '../types';
import { areaMoveTiming, backdropSwapTiming, lineTiming, textSwapTiming } from '../areas/move-timing';
import type { ResolvedPicture } from '../areas/picture';
import { walkthroughTiming } from '../areas/walkthrough';
import type { RevealSpec } from './reveal';
import { helperTiming, readStagger, staggerTiming, type Helpers } from './moves';

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** One snapshot with its helpers applied: its own picture, and the pictures of its reveal steps before it. */
export interface ExpandedSnapshot {
  pictures: Json[];
  reveal: RevealSpec | null;
  helpers: Helpers;
  /** Its areas measured; null for a picture without areas. */
  picture: ResolvedPicture | null;
  faults: string[];
}

export const hasHelpers = (helpers: Helpers): boolean => helpers.slots.length > 0;
const hasAreas = (one: ExpandedSnapshot | undefined): boolean => one !== undefined && one.picture !== null && one.picture.faults.length === 0;

/**
 * The moves into pictures with the timing their helpers give, and the moves with a `stagger`, timed by it
 * (its path too); what the model wrote for an element wins. Also the snapshots whose move a helper timed.
 */
export function timedTransitions(
  transitions: Json[],
  done: ReadonlyMap<string, ExpandedSnapshot>,
  pictures: ReadonlyMap<string, Record<string, ElementState>>,
  known: ReadonlySet<string>,
  baseOf: (id: string) => string | undefined = () => undefined,
  parentOf: (id: string) => string | undefined = () => undefined,
): { transitions: Json[]; staggered: string[]; faults: string[] } {
  const faults: string[] = [];
  const staggered: string[] = [];
  const timed = transitions.map((entry) => {
    const { stagger: staggerField, ...transition } = entry;
    const spec = readStagger(staggerField, `Transition "${String(entry.id)}": stagger`, known, faults);
    const into = done.get(String(transition.toSnapshotId));
    const before = pictures.get(String(transition.fromSnapshotId));
    const after = pictures.get(String(transition.toSnapshotId));
    // D11: between two pictures with areas, and only without a stagger.
    const from = done.get(String(transition.fromSnapshotId));
    const derived = !spec && hasAreas(from) && hasAreas(into);
    // F8: a walkthrough times the move into its picture, unless the transition has a stagger of its own.
    const walkthrough = !spec && hasAreas(into) ? (into?.picture?.walkthrough ?? []) : [];
    if (!before || !after || ((!into || !hasHelpers(into.helpers)) && !spec && !derived && walkthrough.length === 0)) return transition;
    if (spec || walkthrough.length > 0) staggered.push(String(transition.toSnapshotId));
    const own = isRecord(transition.timing) ? transition.timing : {};
    const helped = into && hasHelpers(into.helpers) ? helperTiming(into.helpers, before, after) : {};
    const path = spec ? (spec.path ?? (typeof transition.path === 'string' ? transition.path : 'arc')) : transition.path;
    const swapped = derived ? backdropSwapTiming(from?.picture?.drawn.backdrops ?? {}, into?.picture?.drawn.backdrops ?? {}) : {};
    const lineIds = [...Object.keys(from?.picture?.drawn.lines ?? {}), ...Object.keys(into?.picture?.drawn.lines ?? {})];
    const lined = derived ? lineTiming(before, after, lineIds) : {};
    // F10: the title morph crossfades in place between two pictures with areas, with or without a stagger.
    const texts = hasAreas(from) && hasAreas(into) ? textSwapTiming(before, after, baseOf) : {};
    const walked = walkthrough.length > 0 ? walkthroughTiming(walkthrough, before, after, parentOf) : {};
    const timing = { ...(derived ? { ...areaMoveTiming(before, after), ...swapped, ...lined } : {}), ...texts, ...helped, ...walked, ...(spec ? staggerTiming(spec, before, after) : {}), ...own };
    return { ...transition, timing, ...(path !== undefined ? { path } : {}) };
  });
  return { transitions: timed, staggered, faults };
}
