import { resolveWorldStates } from '../nesting';
import type { ElementState, TimingWindow } from '../types';
import { commitStill, fullStates, requireElement, type StoryDraft } from './builder';
import { assertOrigin, entryBoxes, exitStates, resolveEnter, resolveExit, revealKind, staggerWindows, stillTitle, type Enter, type MotionContext } from './common';
import { addLinks, linkId } from './explain';
import { FADE_FIRST_HOLD_SECONDS } from './fade-first';
import { planPicture, unwantedLinks, type PicturePlan } from './place-plan';
import type { PlaceStep } from './place-types';
import { withTyping } from './typing';

/**
 * `place` describes a whole picture: a title region and a body region. It computes
 * every box once, compares the picture with what is on screen, and derives the
 * motion: listed elements move to their place or enter, the others leave, stay or
 * dim. New body items appear one per beat, each in its final place, so nothing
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
/** Without a settle still, the title and `main` enter in the first half of the first beat, the item after them. */
const OPENING_WINDOW: TimingWindow = { start: 0, end: 0.5 };
const AFTER_OPENING: TimingWindow = { start: 0.35, end: 1 };
const WHOLE_MOVE: TimingWindow = { start: 0, end: 1 };

interface MoveWindows {
  leaving: TimingWindow;
  kept: TimingWindow;
  entering: TimingWindow;
}

/** One still of the picture: the body items it does not show yet, what arrives in it, and how. */
interface PictureStill {
  title: string;
  line: string;
  /** Body items that still wait. */
  waiting: ReadonlySet<string>;
  arriving: readonly string[];
  /** Arriving texts that are typed in, when the step asks for it. */
  typed: readonly string[];
  /** The first still of the step, where the others leave. Later stills have them gone. */
  isFirst: boolean;
  timing: Record<string, TimingWindow>;
  seconds: number;
  hold?: number;
  kind?: 'interim' | 'key';
}

export function place(draft: StoryDraft, step: PlaceStep): StoryDraft {
  const plan = planPicture(draft, step);
  assertLines(step, plan);
  assertOrigins(draft, step, plan);
  const ready = withPictureLinks(draft, plan);
  const isSettled = needsSettle(plan);
  const groups = beatGroups(step, plan);
  return groups.reduce(
    (next, units, index) =>
      commitPicture(next, step, plan, {
        title: stillTitle(draft, beatSubject(plan, units), draft.title, step.titles?.[index]),
        line: step.lines[index] ?? '',
        waiting: new Set(groups.slice(index + 1).flat()),
        arriving: index === 0 && !isSettled ? [...plan.entering, ...units] : units,
        typed: units,
        isFirst: index === 0 && !isSettled,
        timing: beatTiming(plan, units, index === 0 && !isSettled),
        seconds: step.seconds ?? beatSeconds(step, plan),
        kind: revealKind(step.keys, index, groups.length),
      }),
    isSettled ? settle(ready, step, plan) : ready,
  );
}

/** The new body items each beat brings in: one each, or all in one. One empty group when nothing is new. */
function beatGroups(step: PlaceStep, plan: PicturePlan): string[][] {
  return step.reveal === 'together' || plan.units.length === 0 ? [plan.units] : plan.units.map((id) => [id]);
}

function assertLines(step: PlaceStep, plan: PicturePlan): void {
  const units = plan.units.length;
  const together = step.reveal === 'together';
  const beats = beatGroups(step, plan).length;
  if (step.lines.length === beats) return;
  const advice = together ? 'with "together" it is one beat; give one line' : units > 1 ? 'give one line per new item' : 'give one line';
  throw new Error(`"place" brings in ${units} new body item${units === 1 ? '' : 's'} and has ${step.lines.length} line${step.lines.length === 1 ? '' : 's'}; ${advice}`);
}

function assertOrigins(draft: StoryDraft, step: PlaceStep, plan: PicturePlan): void {
  const shown = { ...draft.current?.states, ...plan.boxes };
  assertOrigin(shown, step.enterFrom, 'place');
  assertOrigin(shown, step.exitTo, 'place');
}

/** The engine's lines this picture wants are free to draw; the others are held back, so they retract. */
function withPictureLinks(draft: StoryDraft, plan: PicturePlan): StoryDraft {
  const linked = plan.links.reduce((next, [from, to]) => addLinks(next, from, [to]), draft);
  const held = new Set([...draft.held, ...unwantedLinks(linked, plan)]);
  for (const [from, to] of plan.links) held.delete(linkId(from, to));
  return { ...linked, held };
}

/** New body items wait for a short silent still when anything before them has to leave, move or fade. */
function needsSettle(plan: PicturePlan): boolean {
  return plan.units.length > 0 && plan.leaving.length + plan.moved.length + plan.faded.length > 0;
}

/** The picture without its new body items: the others leave, the kept elements take their final places, the title and `main` enter. */
function settle(draft: StoryDraft, step: PlaceStep, plan: PicturePlan): StoryDraft {
  return commitPicture(draft, step, plan, {
    title: `${stillTitle(draft, beatSubject(plan, plan.units), draft.title, step.titles?.at(-1))} · settle`,
    line: '',
    waiting: new Set(plan.units),
    arriving: plan.entering,
    typed: [],
    isFirst: true,
    timing: moveTiming(plan, SETTLE_WINDOWS),
    seconds: plan.moved.length > 0 ? SETTLE_SECONDS : SETTLE_STILL_SECONDS,
    hold: FADE_FIRST_HOLD_SECONDS,
    kind: 'interim',
  });
}

/** What a still is about, for its title: the item that arrives, else the picture's title, hub or first item. */
function beatSubject(plan: PicturePlan, arriving: readonly string[]): string[] {
  const picture = [...plan.title, ...(plan.main ? [plan.main] : []), ...plan.items];
  return arriving.length === 1 ? [...arriving, ...picture] : picture;
}

function beatSeconds(step: PlaceStep, plan: PicturePlan): number {
  if (plan.units.length === 0) return REARRANGE_SECONDS;
  return step.reveal === 'together' ? TOGETHER_SECONDS : BEAT_SECONDS;
}

/** `carriesAll`: there was no settle still, so this beat also brings in the title and `main`, before its items. */
function beatTiming(plan: PicturePlan, units: readonly string[], carriesAll: boolean): Record<string, TimingWindow> {
  if (plan.units.length === 0) return moveTiming(plan, REARRANGE_WINDOWS);
  const follows = carriesAll && plan.entering.length > 0;
  const span = follows ? AFTER_OPENING : WHOLE_MOVE;
  const windows = units.length > 1 ? staggerWindows(units, { from: span.start, to: span.end }) : follows ? windowsFor(units, span) : {};
  return { ...(follows ? windowsFor(plan.entering, OPENING_WINDOW) : {}), ...windows };
}

function moveTiming(plan: PicturePlan, windows: MoveWindows): Record<string, TimingWindow> {
  return {
    ...windowsFor(plan.leaving, windows.leaving),
    ...windowsFor([...plan.moved, ...plan.faded], windows.kept),
    ...windowsFor(plan.entering, windows.entering),
  };
}

const windowsFor = (ids: readonly string[], window: TimingWindow): Record<string, TimingWindow> => Object.fromEntries(ids.map((id) => [id, window]));

function commitPicture(draft: StoryDraft, step: PlaceStep, plan: PicturePlan, still: PictureStill): StoryDraft {
  const before = draft.current?.states ?? {};
  const context: MotionContext = { camera: plan.camera, boxOf: (id) => plan.boxes[id] ?? before[id] };
  const shown = Object.fromEntries(Object.entries(plan.boxes).filter(([id]) => !still.waiting.has(id)));
  const gone = still.isFirst ? exitStates(plan.leaving, before, resolveExit(step, { to: 'place', style: 'fade' }), context) : {};
  return commitStill(draft, {
    title: still.title,
    line: still.line,
    ...(still.hold != null ? { hold: still.hold } : {}),
    ...(still.kind ? { kind: still.kind } : {}),
    states: { ...carried(draft, still.isFirst ? [] : plan.leaving), ...plan.staying, ...gone, ...withTyping(draft, shown, still.typed, step.typing) },
    camera: plan.camera,
    park: entries(step, plan, still.arriving, context),
    timing: still.timing,
    move: { seconds: still.seconds, ease: step.ease ?? 'settle', path: 'straight' },
  });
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
 * that went out earlier in this step. With no state left behind, an element that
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
