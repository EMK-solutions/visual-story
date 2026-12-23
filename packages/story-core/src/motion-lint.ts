import { toView } from './anchor';
import { isStrokeContent } from './kinds';
import { BACKDROPS } from './lint';
import { viewOfMap } from './maps/half';
import { mapsUnder } from './maps/stack';
import { seenFrame } from './maps/tilt';
import { speechReader } from './speech';
import { isSpeakerOnly } from './staging/types';
import { resolveTimeline, stateAt } from './timeline';
import type { Camera, Element, ElementFrameState, FrameState, Project, TransitionSegment, ViewBox } from './types';
import { displayName } from './verbs/children';

/** What is wrong while the picture moves. Reported, never raised: no draft or build fails on it. */
export interface MotionIssue {
  kind: 'crossing' | 'empty';
  fromSnapshotId: string;
  toSnapshotId: string;
  /** Playhead time of the worst moment. */
  seconds: number;
  /** The two elements that cross; empty for `empty`. */
  elements: string[];
  /** 0 to 1: how much of the smaller box the other one covers, at the worst moment. */
  overlap?: number;
}

/** Inner moments of a move that are looked at: 1/6 to 5/6. */
const SAMPLES = 5;
/** Elements fainter than this do not count as seen when they cross. */
const SEEN_OPACITY = 0.3;
/** Fainter than this counts as nothing in the view. */
const BLANK_OPACITY = 0.1;
/** Boxes must cover more than this share of the smaller one. */
const CROSSING_SHARE = 0.25;
/** Overlaps thinner than this many frame pixels are noise. */
const MIN_OVERLAP_PX = 15;
/** A camera that travels at least this many of its own widths is a move on: its middle may be empty. */
const TRAVEL_SHARE = 0.5;
/** Seconds without a spoken word before a picture that is worth reporting. */
export const SILENCE_LIMIT_SECONDS = 2.5;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function clipped(box: Rect, camera: Rect): Rect | null {
  const x = Math.max(box.x, camera.x);
  const y = Math.max(box.y, camera.y);
  const width = Math.min(box.x + box.width, camera.x + camera.width) - x;
  const height = Math.min(box.y + box.height, camera.y + camera.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

function ancestorIds(elements: readonly Element[], id: string): ReadonlySet<string> {
  const found = new Set<string>();
  for (let parent = elements.find((element) => element.id === id)?.parentId; parent != null && !found.has(parent); parent = elements.find((element) => element.id === parent)?.parentId) {
    found.add(parent);
  }
  return found;
}

/**
 * The top of the family an element belongs to: a part that crosses stands for the whole
 * it belongs to. An item that stands by itself while its box is not among the `seen`
 * ones, as after a zoom into the box, is a family of its own.
 */
function rootOf(elements: readonly Element[], id: string, seen: ReadonlySet<string>): string {
  const parent = elements.find((element) => element.id === elements.find((each) => each.id === id)?.parentId);
  if (!parent) return id;
  const isLabel = parent.content.kind === 'group' && (parent.content.titleId === id || parent.content.iconId === id);
  return parent.content.kind === 'group' && !isLabel && !seen.has(parent.id) ? id : rootOf(elements, parent.id, seen);
}

/** How much of the smaller visible box the two share, or 0 when they only touch or the overlap is a sliver. */
function shareOf(first: ElementFrameState, second: ElementFrameState, camera: Camera, viewportWidth: number, viewOf: (id: string) => Rect): number {
  const a = clipped(first, viewOf(first.elementId));
  const b = clipped(second, viewOf(second.elementId));
  if (!a || !b) return 0;
  const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  const pixels = viewportWidth / camera.width;
  if (across * pixels < MIN_OVERLAP_PX || down * pixels < MIN_OVERLAP_PX) return 0;
  return (across * down) / Math.min(a.width * a.height, b.width * b.height);
}

interface Crossing {
  ids: [string, string];
  share: number;
}

/** The pairs of elements that are seen and cross over each other in one picture as it is seen. */
function crossingsIn(project: Project, frame: FrameState, minOpacity: number): Crossing[] {
  const { elements } = project.story;
  const { elements: states, camera, viewport } = frame;
  const kinds = new Map(elements.map((element) => [element.id, element]));
  const seen = states.filter((state) => {
    const element = kinds.get(state.elementId);
    return element != null && state.opacity > minOpacity && !isStrokeContent(element.content) && !BACKDROPS.has(element.content.kind);
  });
  const ids = new Set(seen.map((state) => state.elementId));
  // A map in one half of the view is cut off at the middle, with all that is on it.
  const halves = new Map(states.flatMap((state) => (state.half ? [[state.elementId, viewOfMap(camera, state.half)] as const] : [])));
  const viewOf = (id: string): Rect => [id, ...ancestorIds(elements, id)].map((each) => halves.get(each)).find((view) => view !== undefined) ?? camera;
  const found: Crossing[] = [];
  seen.forEach((first, index) => {
    for (const second of seen.slice(index + 1)) {
      const share = shareOf(first, second, camera, viewport.width, viewOf);
      if (share <= CROSSING_SHARE) continue;
      if (ancestorIds(elements, first.elementId).has(second.elementId) || ancestorIds(elements, second.elementId).has(first.elementId)) continue;
      const roots: [string, string] = [rootOf(elements, first.elementId, ids), rootOf(elements, second.elementId, ids)];
      // A map that opens out of another one lies on it by design.
      if (mapsUnder(elements, roots[0]).includes(roots[1]) || mapsUnder(elements, roots[1]).includes(roots[0])) continue;
      if (roots[0] !== roots[1]) found.push({ ids: roots, share });
    }
  });
  return found;
}

const pairKey = (ids: readonly string[]): string => [...ids].sort().join('|');

/** One end of a move, read once: the picture as the timeline gives it and as it is seen (a tilted map's labels at their places). */
interface MoveEnd {
  states: ReadonlyMap<string, ElementFrameState>;
  camera: Camera;
  viewport: ViewBox;
  seen: FrameState;
}

/** What every check of one move reads: its two ends and the elements anchored to the view. */
interface MoveContext {
  from: MoveEnd;
  to: MoveEnd;
  anchored: ReadonlySet<string>;
}

function moveEnd(project: Project, seconds: number): MoveEnd {
  const frame = stateAt(project, seconds);
  return { states: new Map(frame.elements.map((state) => [state.elementId, state])), camera: frame.camera, viewport: frame.viewport, seen: seenFrame(project, frame) };
}

/** The pairs in which one element enters out of the other, along the line between them: an item of a ring comes out of its hub by design. */
function poppingPairs(project: Project, { from, to }: MoveContext): string[] {
  const states = new Map(from.seen.elements.map((state) => [state.elementId, state]));
  const after = new Map(to.seen.elements.map((state) => [state.elementId, state]));
  const seen = new Set([...after.values()].filter((state) => state.opacity > SEEN_OPACITY).map((state) => state.elementId));
  const entersFrom = (id: string, hub: string): boolean => {
    const [own, other] = [states.get(id), states.get(hub)];
    if (!own || !other || own.opacity > BLANK_OPACITY || (after.get(id)?.opacity ?? 0) <= SEEN_OPACITY) return false;
    const [x, y] = [own.x + own.width / 2, own.y + own.height / 2];
    return x > other.x && x < other.x + other.width && y > other.y && y < other.y + other.height;
  };
  return project.story.elements.flatMap(({ content }) => {
    if (content.kind !== 'connector') return [];
    const { fromId, toId } = content;
    return entersFrom(fromId, toId) || entersFrom(toId, fromId) ? [pairKey([rootOf(project.story.elements, fromId, seen), rootOf(project.story.elements, toId, seen)])] : [];
  });
}

const SIDES = ['x', 'y', 'width', 'height'] as const;

/** Whether one element takes the place of the other: both stand still in the same box, and one goes while the other comes (`replace`). */
function isReplaced({ from: before, to: after }: MoveContext, [first, second]: readonly string[]): boolean {
  const ends = [before.states.get(first ?? ''), before.states.get(second ?? ''), after.states.get(first ?? ''), after.states.get(second ?? '')];
  const [from, other, to, next] = ends;
  if (!from || !other || !to || !next) return false;
  const isOneBox = ends.every((state) => state !== undefined && SIDES.every((side) => Math.abs(state[side] - from[side]) < 1));
  return isOneBox && from.opacity > SEEN_OPACITY !== other.opacity > SEEN_OPACITY && to.opacity > SEEN_OPACITY !== next.opacity > SEEN_OPACITY && from.opacity > SEEN_OPACITY !== to.opacity > SEEN_OPACITY;
}

const sameCamera = (a: Camera, b: Camera): boolean => SIDES.every((side) => a[side] === b[side]);

/** Whether a box has the same place and size in the viewport at both ends of a move, within a design pixel. */
function isSameOnScreen(first: ElementFrameState, from: MoveEnd, second: ElementFrameState, to: MoveEnd): boolean {
  const [a, b] = [toView(first, from.camera), toView(second, to.camera)];
  const sizeOf = (side: (typeof SIDES)[number], { width, height }: ViewBox): number => (side === 'x' || side === 'width' ? width : height);
  return SIDES.every((side) => {
    const [size, next] = [sizeOf(side, from.viewport), sizeOf(side, to.viewport)];
    // `a · size − b · next`, written so that two viewports of one size give the difference of the shares × the size.
    return Math.abs((a[side] - b[side]) * size + b[side] * (size - next)) <= 1;
  });
}

/**
 * Whether the pair is an element anchored to the view and a world element that passes under it only because the camera
 * moves: the move changes the camera, the anchored element is at the same place on screen at both ends, and the world
 * element's world box stays the same (it may fade where it is), as content scrolls under a header that stays. An anchored
 * element that moves on screen through a world element counts, with or without a camera move.
 */
function isUnderView(context: MoveContext, ids: readonly string[]): boolean {
  const { from, to, anchored } = context;
  const [first, second] = ids;
  if (first === undefined || second === undefined || anchored.has(first) === anchored.has(second)) return false;
  if (sameCamera(from.camera, to.camera)) return false;
  const [top, world] = anchored.has(first) ? [first, second] : [second, first];
  const [topFrom, topTo, worldFrom, worldTo] = [from.states.get(top), to.states.get(top), from.states.get(world), to.states.get(world)];
  if (!topFrom || !topTo || !worldFrom || !worldTo) return false;
  return isSameOnScreen(topFrom, from, topTo, to) && SIDES.every((side) => Math.abs(worldFrom[side] - worldTo[side]) < 1);
}

function moveIssues(project: Project, move: TransitionSegment): MotionIssue[] {
  const base = { fromSnapshotId: move.fromSnapshotId, toSnapshotId: move.toSnapshotId };
  const anchored = new Set(project.story.elements.filter((element) => element.anchor === 'view').map((element) => element.id));
  const context: MoveContext = { from: moveEnd(project, move.startSeconds), to: moveEnd(project, move.startSeconds + move.durationSeconds), anchored };
  const standing = new Set([...crossingsIn(project, context.from.seen, SEEN_OPACITY), ...crossingsIn(project, context.to.seen, SEEN_OPACITY)].map(({ ids }) => pairKey(ids)));
  const popping = new Set(poppingPairs(project, context));
  const worst = new Map<string, MotionIssue>();
  const blanks: MotionIssue[] = [];
  const [before, after] = [context.from.seen.camera, context.to.seen.camera];
  // Under a speaker who grows over the picture, nothing has to be seen.
  const isCovered = project.story.snapshots.some((snapshot) => (snapshot.id === move.fromSnapshotId || snapshot.id === move.toSnapshotId) && isSpeakerOnly(snapshot));
  const travels = Math.hypot(after.x - before.x, after.y - before.y) >= TRAVEL_SHARE * before.width;
  for (let index = 1; index <= SAMPLES; index += 1) {
    const seconds = move.startSeconds + (move.durationSeconds * index) / (SAMPLES + 1);
    const frame = seenFrame(project, stateAt(project, seconds));
    for (const { ids, share } of crossingsIn(project, frame, SEEN_OPACITY)) {
      const key = pairKey(ids);
      if (standing.has(key) || popping.has(key) || (worst.get(key)?.overlap ?? 0) >= share || isReplaced(context, ids) || isUnderView(context, ids)) continue;
      worst.set(key, { kind: 'crossing', ...base, seconds, elements: [...ids], overlap: share });
    }
    const isBlank = frame.elements.every((state) => state.opacity <= BLANK_OPACITY || !clipped(state, frame.camera));
    if (isBlank && !travels && !isCovered) blanks.push({ kind: 'empty', ...base, seconds, elements: [] });
  }
  return [...worst.values(), ...blanks.slice(0, 1)];
}

/**
 * What looks wrong while the story moves between stills: two seen elements that pass
 * through each other (they do not overlap in the still before or after), and a view with
 * nothing in it in the middle of a move. Strokes, backdrops, a part and its own parent,
 * an item that pops out of its hub, a world element that passes under one anchored to the view only because the
 * camera moves (the anchored one stays at its place on screen), and thin overlaps do not count. A move that carries the camera far away may be empty,
 * and so may one to or from a picture that the speaker fills.
 * Chronological. Never throws on what it finds.
 * A check for the story as written: for a project with a voice, pass `withoutVoice(project)`.
 */
export function motionIssues(project: Project): MotionIssue[] {
  return resolveTimeline(project)
    .segments.filter((segment): segment is TransitionSegment => segment.kind === 'transition' && segment.durationSeconds > 0)
    .flatMap((move) => moveIssues(project, move))
    .sort((first, second) => first.seconds - second.seconds);
}

/** An issue in words: `crossing Triage × Beds 41% at 12.4 s`. */
export function describeMotionIssue(project: Project, issue: MotionIssue): string {
  const at = `at ${issue.seconds.toFixed(1)} s`;
  if (issue.kind === 'empty') return `empty view ${at}`;
  const names = issue.elements.map((id) => displayName(project.story.elements, id)).join(' × ');
  return `crossing ${names} ${Math.round((issue.overlap ?? 0) * 100)}% ${at}`;
}

/** A stretch with no spoken word, ended by the first word of the picture at `seconds`. */
export interface Silence {
  snapshotId: string;
  /** Playhead time of the first word. */
  seconds: number;
  /** How long nothing was said before it. */
  length: number;
}

/**
 * Stretches over `limit` seconds in which nothing is said before a picture speaks:
 * the moves between one spoken hold and the next (holds of no length do not speak).
 * The first picture speaks at 0.
 * A check for the story as written: for a project with a voice, pass `withoutVoice(project)`.
 */
export function silences(project: Project, limit: number = SILENCE_LIMIT_SECONDS): Silence[] {
  const read = speechReader(project.speech);
  const found: Silence[] = [];
  let quietSince = 0;
  for (const segment of resolveTimeline(project).segments) {
    if (segment.kind !== 'hold' || segment.durationSeconds <= 0) continue;
    if (read(segment).every(({ text }) => text === '')) continue;
    const length = segment.startSeconds - quietSince;
    if (length > limit) found.push({ snapshotId: segment.snapshotId, seconds: segment.startSeconds, length });
    quietSince = segment.startSeconds + segment.durationSeconds;
  }
  return found;
}
