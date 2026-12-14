import { describeIssue, pictureIssues } from '../lint';
import { resolveWorldStates } from '../nesting';
import type { ElementState, TimingWindow } from '../types';
import { REST_SECONDS } from './back';
import { commitStill, fullStates, isLeaning, requireElement, type StoryDraft } from './builder';
import { assertOrigin, entryBoxes, exitStates, resolveEnter, resolveExit, revealKind, staggerWindows, stillTitle, type Enter, type MotionContext } from './common';
import { addLink, linkId } from './explain';
import { FADE_FIRST_HOLD_SECONDS, fadeFirst } from './fade-first';
import { mapsShown } from './map-return';
import { planPicture, unwantedLinks, type PicturePlan } from './place-plan';
import type { PlaceStep } from './place-types';
import { descendants } from './regroup';
import { beatsPerItem, hasWays, revealBeats, withMainBeat } from './reveal-beats';
import { withCounting } from './counting';
import { typedInside, withTyping } from './typing';

/**
 * `place` describes a whole picture: a title region and a body region. It computes
 * every box once, compares the picture with what is on screen, and derives the
 * motion: listed elements move to their place or enter, the others leave, stay or
 * dim. New body items appear one per beat (a box with or before its children, as the lines count), each in its final place, so nothing
 * shifts during the reveal. It never moves the camera, and refuses a picture that would not be readable.
 */

const VISIBLE = 0.01;
/** The settle still rearranges the picture before anything new in the body arrives. */
const SETTLE_SECONDS = 1.2;
const SETTLE_STILL_SECONDS = 0.6;
const BEAT_SECONDS = 1;
const TOGETHER_SECONDS = 1.8;
const REARRANGE_SECONDS = 1.6;
const SETTLE_WINDOWS: MoveWindows = { leaving: { start: 0, end: 0.4 }, kept: { start: 0.2, end: 1 }, entering: { start: 0.5, end: 1 } };
const REARRANGE_WINDOWS: MoveWindows = { leaving: { start: 0, end: 0.4 }, kept: { start: 0.15, end: 0.85 }, entering: { start: 0.55, end: 1 } };
/** `pace: 'quick'`: the fade, the first beat that also rearranges the picture, and the settle still and beat when what stands elsewhere has to vanish first. */
const QUICK_FADE = { seconds: 0.3, hold: 0 };
const QUICK_BEAT_SECONDS = 1.1;
const QUICK_SETTLE_SECONDS = 0.5;
const QUICK_SETTLED_BEAT_SECONDS = 0.8;
const QUICK_WINDOWS: MoveWindows = { leaving: { start: 0, end: 0.35 }, kept: { start: 0, end: 0.7 }, entering: { start: 0.35, end: 0.85 } };
const QUICK_ITEMS: TimingWindow = { start: 0.45, end: 1 };
/** `pace: 'steady'`: the first word comes this soon, and a picture that replaces all there was takes one move. The old one is as good as gone when the new one can be read. */
const STEADY_SILENCE_SECONDS = 2.5;
const STEADY_SETTLE_SECONDS = 1;
const SWAP_SECONDS = 1.5;
const SWAP_WINDOWS: MoveWindows = { leaving: { start: 0, end: 0.5 }, kept: { start: 0, end: 0.5 }, entering: { start: 0.25, end: 0.85 } };
const SWAP_ITEMS: TimingWindow = { start: 0.25, end: 1 };
/** Without a settle still, the title and `main` enter in the first half of the first beat, the item after them. */
const OPENING_WINDOW: TimingWindow = { start: 0, end: 0.5 };
const AFTER_OPENING: TimingWindow = { start: 0.35, end: 1 };
const WHOLE_MOVE: TimingWindow = { start: 0, end: 1 };
/** Over before anyone sees it. */
const AT_ONCE: TimingWindow = { start: 0, end: 0.001 };

interface MoveWindows {
  leaving: TimingWindow;
  kept: TimingWindow;
  entering: TimingWindow;
}

/** One still of the picture: the body items it does not show yet, what arrives in it, and how. */
interface PictureStill {
  title: string;
  line: string;
  /** Body items with their headers, and children of body items, that still wait. */
  waiting: ReadonlySet<string>;
  arriving: readonly string[];
  /** Arriving texts that are typed in, when the step asks for it. */
  typed: readonly string[];
  /** Arriving stats that count up, when the step asks for it: the body items and the opening of a beat. Not the settle still, which has no line. */
  counted: readonly string[];
  /** The others leave in this still. Otherwise they are gone already. */
  isLeaving: boolean;
  timing: Record<string, TimingWindow>;
  seconds: number;
  hold?: number;
  kind?: 'interim' | 'key';
}

export function place(draft: StoryDraft, step: PlaceStep): StoryDraft {
  const plan = planPicture(draft, step);
  assertLines(step, plan);
  assertOrigins(draft, step, plan);
  const isSettled = step.opening !== undefined || (!isSwap(step, plan) && needsSettle(plan, step.pace === 'quick'));
  const isHurried = !isSettled && (step.pace === 'quick' || isSwap(step, plan));
  const isFaded = fadesOthers(step, plan);
  const ready = withPicture(hasFadeStill(plan) ? fadeParts(draft, step, plan) : draft, plan);
  const groups = beatGroups(step, plan);
  const drawing = isSettled ? {} : lineTiming(draft, ready, plan);
  // Lines enough for a beat of its own: `main` then waits for it.
  const spoken = plan.units.length > 0 && groups[0]?.length === 0 ? plan.main : undefined;
  // The title and `main` enter in the settle still, or else in the first beat, before its items.
  const opening = isSettled ? plan.entering.filter((id) => plan.outside.includes(id) || id === spoken) : plan.entering;
  return groups.reduce(
    (next, units, index) =>
      commitPicture(next, step, plan, {
        title: stillTitle(draft, beatSubject(plan, index === 0 && spoken !== undefined ? [spoken] : groups.length > 1 ? units.slice(0, 1) : units), draft.title, step.titles?.[index]),
        line: step.lines[index] ?? '',
        ...(step.lines.length === 0 ? { hold: step.rest ?? REST_SECONDS } : {}),
        waiting: new Set(withSilent(plan, groups.slice(index + 1).flat())),
        arriving: [...(index === 0 ? opening : []), ...withSilent(plan, units)],
        typed: units,
        counted: [...(index === 0 ? opening : []), ...units],
        isLeaving: index === 0 && !isSettled && !isFaded,
        timing: { ...(isHurried && index === 0 ? quickTiming(step, plan, units) : beatTiming(plan, units, [...(index === 0 ? opening : []), ...silentWith(plan, units)], isSettled)), ...drawing },
        seconds: step.seconds ?? (isHurried && index === 0 ? (isSwap(step, plan) ? SWAP_SECONDS : QUICK_BEAT_SECONDS) : beatSeconds(step, plan, units, isSettled, index === 0)),
        kind: revealKind(step.keys, index, groups.length),
      }),
    isSettled ? settle(ready, step, plan, spoken) : ready,
  );
}

/** The new body items each beat brings in: as many at once as the lines ask for, or all in one. One empty group when nothing is new. */
function beatGroups(step: PlaceStep, plan: PicturePlan): string[][] {
  if (step.reveal === 'together' || plan.units.length === 0) return [plan.units];
  return withMainBeat(plan.main !== undefined && plan.entering.includes(plan.main), step.lines.length, (count) => revealBeats(plan.arrivals, count)) ?? plan.units.map((id) => [id]);
}

/** The headers, and the divider, that enter in the beat of these units, before them. */
const silentWith = (plan: PicturePlan, units: readonly string[]): string[] => units.flatMap((id) => plan.leads[id] ?? []);
const withSilent = (plan: PicturePlan, units: readonly string[]): string[] => [...silentWith(plan, units), ...units];

function assertLines(step: PlaceStep, plan: PicturePlan): void {
  const units = plan.units.length;
  const together = step.reveal === 'together';
  const beats = beatGroups(step, plan).length;
  const isRest = units === 0 && step.lines.length === 0;
  if (step.lines.length === beats || isRest) return;
  const advice = together ? 'with "together" it is one beat; give one line' : hasWays(plan.arrivals) ? `give one line per body item (${beatsPerItem(plan.arrivals).length}) or one per body item and child (${units})` : units > 1 ? 'give one line per new item' : 'give one line';
  throw new Error(`"place" brings in ${units} new body item${units === 1 ? '' : 's'}${plan.units.some((id) => plan.children.includes(id)) ? ' (those inside a box count)' : ''} and has ${step.lines.length} line${step.lines.length === 1 ? '' : 's'}; ${advice}`);
}

function assertOrigins(draft: StoryDraft, step: PlaceStep, plan: PicturePlan): void {
  const states = originStates(draft, plan);
  assertOrigin(states, step.enterFrom, 'place');
  assertOrigin(states, step.exitTo, 'place');
}

/** The box of anything elements may come from or go to: its place in this picture, else where it is now. */
function originStates(draft: StoryDraft, plan: PicturePlan): Record<string, ElementState> {
  const listed = Object.entries(plan.elementOf).map(([shown, id]) => [id, plan.boxes[shown] as ElementState] as const);
  return { ...draft.current?.states, ...Object.fromEntries(listed), ...plan.boxes };
}

/**
 * The draft the stills are made from: groups take their new rooms, and the engine's
 * lines this picture wants are free to draw; the others are held back, so they retract.
 */
function withPicture(draft: StoryDraft, plan: PicturePlan): StoryDraft {
  const linked = plan.links.reduce(addLink, { ...draft, elements: plan.elements });
  const held = new Set([...draft.held, ...plan.outgoing, ...unwantedLinks(linked, plan)]);
  for (const link of plan.links) held.delete(linkId(link.from, link.to, link));
  return { ...linked, held, gone: plan.gone, rooms: plan.rooms, ordinary: plan.ordinary };
}

/** With a fade still, the others fade in it too, unless the step sends them off its own way. */
function fadesOthers(step: PlaceStep, plan: PicturePlan): boolean {
  return plan.fading.length > 0 && step.exitTo == null && step.exitStyle == null;
}

/**
 * A silent still before anything moves: of every element that only keeps one part,
 * the rest fades where it stands, and so does what would pass over its neighbours.
 */
function fadeParts(draft: StoryDraft, step: PlaceStep, plan: PicturePlan): StoryDraft {
  const fading = [...plan.fading, ...(fadesOthers(step, plan) ? plan.leaving : [])];
  return withoutParts(fadeFirst(draft, fading, pictureTitle(draft, step, plan), plan.detaching, step.pace ? QUICK_FADE : undefined), plan.crossing);
}

/** The last still without these parts: gone from it, they fade where they were, and the next still brings them in at their new places. */
function withoutParts(draft: StoryDraft, ids: readonly string[]): StoryDraft {
  if (ids.length === 0) return draft;
  const absent = new Set(ids);
  const last = draft.snapshots.length - 1;
  const strip = (states: Record<string, ElementState>): Record<string, ElementState> => Object.fromEntries(Object.entries(states).filter(([id]) => !absent.has(id)));
  return { ...draft, snapshots: draft.snapshots.map((snapshot, index) => (index === last ? { ...snapshot, states: strip(snapshot.states) } : snapshot)) };
}

/** `steady`, and nothing listed was on screen: the new picture comes in while the old one fades, so the view is never empty. */
const isSwap = (step: PlaceStep, plan: PicturePlan): boolean => step.pace === 'steady' && plan.kept.length === 0 && plan.leaving.length > 0 && plan.behind.length === 0;

/**
 * New body items wait for a short silent still when anything before them has to leave,
 * move or fade. What still stands outside the view vanishes there in that still too.
 * In a hurry only that counts: the rest moves in the first beat.
 */
function needsSettle(plan: PicturePlan, isQuick: boolean): boolean {
  if (plan.behind.length > 0) return true;
  if (isQuick) return false;
  return plan.units.length > 0 && plan.leaving.length + plan.outgoing.length + plan.moved.length + plan.shifted.length + plan.faded.length > 0;
}

/** The picture before its first beat, without its new body items: the others leave, the kept elements take their final places, the title and `main` enter, unless `main` has a line (`spoken`). */
function settle(draft: StoryDraft, step: PlaceStep, plan: PicturePlan, spoken: string | undefined): StoryDraft {
  return commitPicture(draft, step, plan, {
    title: `${pictureTitle(draft, step, plan)} · settle`,
    line: step.opening ?? '',
    waiting: new Set([...withSilent(plan, plan.units), ...plan.outside, ...(spoken ? [spoken] : [])]),
    arriving: plan.entering.filter((id) => !plan.outside.includes(id) && id !== spoken),
    typed: [],
    counted: [],
    isLeaving: !fadesOthers(step, plan),
    timing: { ...moveTiming(plan, SETTLE_WINDOWS), ...vanishTiming(draft, plan) },
    seconds: settleSeconds(step, plan),
    ...(step.opening === undefined ? { hold: step.pace ? 0 : FADE_FIRST_HOLD_SECONDS } : {}),
    kind: 'interim',
  });
}

const hasFadeStill = (plan: PicturePlan): boolean => plan.fading.length + plan.crossing.length > 0;

function settleSeconds(step: PlaceStep, plan: PicturePlan): number {
  if (step.pace === 'quick') return QUICK_SETTLE_SECONDS;
  if (plan.moved.length + plan.shifted.length === 0) return SETTLE_STILL_SECONDS;
  return step.pace === 'steady' && hasFadeStill(plan) ? STEADY_SETTLE_SECONDS : SETTLE_SECONDS;
}

/** What a still is about, for its title: the item that arrives, else the picture's title, hub or first item. */
function beatSubject(plan: PicturePlan, arriving: readonly string[]): string[] {
  const picture = [...plan.title, ...(plan.main ? [plan.main] : []), ...plan.items];
  return (arriving.length === 1 ? [...arriving, ...picture] : picture).map((id) => plan.elementOf[id] ?? id);
}

/** The name of the finished picture, for the stills that lead to it. */
function pictureTitle(draft: StoryDraft, step: PlaceStep, plan: PicturePlan): string {
  return stillTitle(draft, beatSubject(plan, plan.units), draft.title, step.titles?.at(-1));
}

function beatSeconds(step: PlaceStep, plan: PicturePlan, units: readonly string[], isSettled: boolean, isFirst: boolean): number {
  if (isSettled && step.opening === undefined && step.pace === 'quick' && isFirst) return QUICK_SETTLED_BEAT_SECONDS;
  if (plan.units.length === 0) return isSettled ? BEAT_SECONDS : REARRANGE_SECONDS;
  const seconds = step.reveal === 'together' || units.length > 1 ? TOGETHER_SECONDS : BEAT_SECONDS;
  if (step.pace !== 'steady' || !isSettled || !isFirst) return seconds;
  return Math.min(seconds, STEADY_SILENCE_SECONDS - settleSeconds(step, plan) - (hasFadeStill(plan) ? QUICK_FADE.seconds : 0));
}

/** A first beat that does everything: the others leave, the kept elements take their places, and the title and the new items come in right behind them. */
function quickTiming(step: PlaceStep, plan: PicturePlan, units: readonly string[]): Record<string, TimingWindow> {
  const [windows, span] = isSwap(step, plan) ? [SWAP_WINDOWS, SWAP_ITEMS] : [QUICK_WINDOWS, QUICK_ITEMS];
  const items = units.length > 1 ? staggerWindows(units, { from: span.start, to: span.end }) : windowsFor(units, span);
  return { ...moveTiming(plan, windows), ...windowsFor(silentWith(plan, units), windows.entering), ...items };
}

/** `opening`: the title items, `main` and headers this beat also brings in, before its items. */
function beatTiming(plan: PicturePlan, units: readonly string[], opening: readonly string[], isSettled: boolean): Record<string, TimingWindow> {
  if (plan.units.length === 0) return isSettled ? {} : moveTiming(plan, REARRANGE_WINDOWS);
  const follows = opening.length > 0;
  const span = follows ? AFTER_OPENING : WHOLE_MOVE;
  const windows = units.length > 1 ? staggerWindows(units, { from: span.start, to: span.end }) : follows ? windowsFor(units, span) : {};
  return { ...(follows ? windowsFor(opening, OPENING_WINDOW) : {}), ...windows };
}

/**
 * A picture that brings nothing but lines draws them one after another, over the
 * whole move. Beside anything else that changes, lines draw together at its end.
 */
function lineTiming(draft: StoryDraft, ready: StoryDraft, plan: PicturePlan): Record<string, TimingWindow> {
  const states = fullStates(draft);
  const isDrawn = (id: string): boolean => (states[id]?.draw ?? 0) > VISIBLE;
  const isStill = [plan.units, plan.entering, plan.leaving, plan.outgoing, plan.moved, plan.shifted, plan.faded, plan.crossing, plan.fading, plan.returning].every((ids) => ids.length === 0);
  const lines = plan.links.map((link) => linkId(link.from, link.to, link)).filter((id) => !isDrawn(id));
  if (!isStill || lines.length < 2 || unwantedLinks(ready, plan).some(isDrawn)) return {};
  return staggerWindows(lines, { from: 0, to: 1 });
}

function moveTiming(plan: PicturePlan, windows: MoveWindows): Record<string, TimingWindow> {
  return {
    ...windowsFor([...plan.leaving, ...plan.outgoing], windows.leaving),
    ...windowsFor([...plan.moved, ...plan.shifted, ...plan.faded], windows.kept),
    ...windowsFor([...plan.entering, ...plan.crossing], windows.entering),
  };
}

/** What vanishes outside the view, and the lines that ended there, must not be seen crossing it. */
function vanishTiming(draft: StoryDraft, plan: PicturePlan): Record<string, TimingWindow> {
  const ids = [...new Set([...plan.behind, ...plan.outside])];
  const moved = new Set([...ids, ...descendants(draft, ids)]);
  const states = fullStates(draft);
  const lines = draft.elements.flatMap(({ id, content }) =>
    content.kind === 'connector' && states[id] && (moved.has(content.fromId) || moved.has(content.toId)) ? [id] : [],
  );
  return windowsFor([...ids, ...lines], AT_ONCE);
}

const windowsFor = (ids: readonly string[], window: TimingWindow): Record<string, TimingWindow> => Object.fromEntries(ids.map((id) => [id, window]));

function commitPicture(draft: StoryDraft, step: PlaceStep, plan: PicturePlan, still: PictureStill): StoryDraft {
  const before = draft.current?.states ?? {};
  const placed = originStates(draft, plan);
  const context: MotionContext = { camera: plan.camera, boxOf: (id) => placed[id] };
  const shown = Object.fromEntries(Object.entries(plan.boxes).filter(([id]) => !still.waiting.has(id)));
  const gone = still.isLeaving ? exitStates(plan.leaving, before, resolveExit(step, { to: 'place', style: 'fade' }), context) : {};
  const hidden = entries(step, plan, plan.outside.filter((id) => still.waiting.has(id)), context);
  const committed = commitStill({ ...draft, held: heldIn(draft, plan, still.waiting) }, {
    title: still.title,
    line: still.line,
    ...(still.hold != null ? { hold: still.hold } : {}),
    ...(still.kind ? { kind: still.kind } : {}),
    states: { ...carried(draft, [...plan.behind, ...plan.returning, ...(still.isLeaving ? [] : plan.leaving)]), ...fadedOut(draft, plan.outgoing), ...hidden, ...plan.staying, ...gone, ...withCounting(draft, withTyping(draft, shown, still.typed, step.typing), still.counted, step.counting) },
    camera: plan.camera,
    // The whole map shows again, so a tilt that went with a close view ends.
    ...(step.mapAt !== undefined && isLeaning(draft) ? { looks: Object.fromEntries(mapsShown(draft.elements, fullStates(draft)).map((id) => [id, { tilt: 0 }])) } : {}),
    isParkedInRoom: true,
    park: { ...plan.growing, ...entries(step, plan, still.arriving, context) },
    timing: still.timing,
    move: { seconds: still.seconds, ease: step.ease ?? 'settle', path: 'straight' },
  });
  const next = typedInside(committed, still.typed, step.typing);
  assertReadablePicture(next, plan);
  return next;
}

/**
 * Refuses a still in which two elements overlap or a listed one is cut off. An
 * element that only stays may reach out of the view: a zoom leaves neighbours so.
 */
function assertReadablePicture(draft: StoryDraft, plan: PicturePlan): void {
  const still = draft.snapshots.at(-1);
  if (!still) return;
  const isStaying = (id: string): boolean => plan.staying[id] !== undefined;
  const concerned = new Set([...Object.keys(plan.boxes), ...Object.keys(plan.staying)]);
  const issue = pictureIssues(draft.elements, still, draft.frame, concerned).find(({ kind, ids }) => kind === 'overlap' || !ids.every(isStaying));
  if (!issue) return;
  const advice = issue.ids.every(isStaying) ? ' and both stay on screen; list one of them in the picture, or let the others leave' : '';
  throw new Error(`"place": ${describeIssue(draft.elements, issue)}${advice}`);
}

/** Children that left their group, hidden where they stood in it. */
function fadedOut(draft: StoryDraft, ids: readonly string[]): Record<string, ElementState> {
  return Object.fromEntries(ids.flatMap((id) => (draft.current?.states[id] ? [[id, { ...draft.current.states[id], opacity: 0 }]] : [])));
}

/** What is held back in a still: what the draft holds, with the picture's children held only until their beat. */
function heldIn(draft: StoryDraft, plan: PicturePlan, waiting: ReadonlySet<string>): ReadonlySet<string> {
  const arrived = new Set(plan.children.filter((id) => !waiting.has(id)));
  return new Set([...draft.held, ...plan.children].filter((id) => !arrived.has(id)));
}

/** Where arriving elements come from: a connected body item pops out of `main`, everything else rises in place. */
function entries(step: PlaceStep, plan: PicturePlan, arriving: readonly string[], context: MotionContext): Record<string, ElementState> {
  const inPlace: Enter = { from: 'place', style: 'rise' };
  const fromMain: Enter = plan.main && plan.links.length > 0 ? { from: plan.main, style: 'pop' } : inPlace;
  const isItem = (id: string): boolean => plan.items.includes(id);
  return {
    ...entryBoxes(arriving.filter((id) => !isItem(id)), plan.boxes, resolveEnter(step, inPlace), context),
    ...entryBoxes(arriving.filter(isItem), plan.boxes, resolveEnter(step, fromMain), context),
  };
}

/**
 * The current states without the elements that have left: hidden ones, and those
 * in `gone`, which went out earlier in this step or go back into their element. With no state left behind, an element that
 * comes back enters like a new one instead of flying in from where it last stood.
 */
function carried(draft: StoryDraft, gone: readonly string[]): Record<string, ElementState> {
  if (!draft.current) return {};
  const left = new Set(gone);
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  const isShowing = (id: string): boolean => (world[id]?.opacity ?? 0) > VISIBLE;
  return Object.fromEntries(
    Object.entries(draft.current.states).filter(([id, state]) => {
      if (left.has(id)) return false;
      const parent = requireElement(draft, id).parentId;
      return state.opacity > VISIBLE || (parent != null && isShowing(parent));
    }),
  );
}
