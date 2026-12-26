import type { ElementState } from '../types';
import { viaStops } from '../areas/anchor-fields';
import { areaMoveTiming, backdropSwapTiming, lineTiming, staggerAfterLeaving, staggeredLineTiming, textSwapTiming } from '../areas/move-timing';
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
 * `isInStep(fromId, toId)`: the place the animation has changes its size between the two pictures, so what stays moves with it.
 */
export function timedTransitions(
  transitions: Json[],
  done: ReadonlyMap<string, ExpandedSnapshot>,
  pictures: ReadonlyMap<string, Record<string, ElementState>>,
  known: ReadonlySet<string>,
  baseOf: (id: string) => string | undefined = () => undefined,
  parentOf: (id: string) => string | undefined = () => undefined,
  isInStep: (fromId: string, toId: string) => boolean = () => false,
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
    const grounds = { before: from?.picture?.drawn.backdrops ?? {}, after: into?.picture?.drawn.backdrops ?? {} };
    const swapped = derived ? backdropSwapTiming(grounds.before, grounds.after) : {};
    const lines = { ...(from?.picture?.drawn.lines ?? {}), ...(into?.picture?.drawn.lines ?? {}) };
    const lined = derived ? lineTiming(before, after, Object.keys(lines)) : {};
    // F10: the title morph crossfades in place between two pictures with areas, with or without a stagger.
    const texts = hasAreas(from) && hasAreas(into) ? textSwapTiming(before, after, baseOf) : {};
    const walked = walkthrough.length > 0 ? walkthroughTiming(walkthrough, before, after, parentOf) : {};
    // The windows hold in the last leg of a move with a `via`.
    const lastStart = viaStops(transition.via).pop() ?? String(transition.fromSnapshotId);
    const inStep = isInStep(lastStart, String(transition.toSnapshotId));
    const groupWindows = spec ? staggerTiming(spec, before, after) : {};
    const skipped = new Set([...Object.keys(lines), ...Object.keys(texts), ...Object.keys(helped), ...Object.keys(own)]);
    const staggerWindows = spec && inStep && hasAreas(from) && hasAreas(into) ? staggerAfterLeaving(groupWindows, { before, after, named: new Set(spec.groups.flat()), skipped, grounds, parentOf }) : groupWindows;
    // Nit 2 of the P5 review: a stagger does not name the lines; each draws with the later of its two ends.
    const staggeredLines = spec ? staggeredLineTiming(before, after, lines, staggerWindows) : {};
    const moved = derived ? areaMoveTiming(before, after, { isInStep: inStep }) : {};
    const timing = { ...(derived ? { ...moved, ...swapped, ...lined } : {}), ...texts, ...helped, ...walked, ...staggerWindows, ...staggeredLines, ...own };
    return { ...transition, timing, ...(path !== undefined ? { path } : {}) };
  });
  return { transitions: timed, staggered, faults };
}

/**
 * The moves between the steps of a reveal (`splitBeats` writes them untimed): a diagram line that a step brings draws
 * once its newer end has arrived (`LINE_WINDOWS`). Moves without such a line are left as they are.
 */
export function timedStepMoves(transitions: readonly Json[], done: ReadonlyMap<string, ExpandedSnapshot>, pictures: ReadonlyMap<string, Record<string, ElementState>>): Json[] {
  const linesOf = new Map([...done.values()].flatMap((one) => one.pictures.map((picture) => [String(picture.id), one.picture?.drawn.lines ?? {}] as const)));
  return transitions.map((transition) => {
    if (!/--build-\d+$/.test(String(transition.id))) return transition;
    const before = pictures.get(String(transition.fromSnapshotId));
    const after = pictures.get(String(transition.toSnapshotId));
    const lines = linesOf.get(String(transition.toSnapshotId)) ?? {};
    if (!before || !after || Object.keys(lines).length === 0) return transition;
    const lined = lineTiming(before, after, Object.keys(lines));
    if (Object.keys(lined).length === 0) return transition;
    const own = isRecord(transition.timing) ? transition.timing : {};
    return { ...transition, timing: { ...lined, ...own } };
  });
}
