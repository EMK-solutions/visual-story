import { AREA_MOVE_WINDOWS } from '../areas/move-timing';
import { stagger } from '../free/moves';
import { moveView, projectViews } from '../staging/viewport';
import type { ElementState, Project, Snapshot, TimingWindow, Transition } from '../types';
import type { KeyFramesRead } from './read';
import { FALLBACK_MOVES, type HintMove } from './types';

/**
 * Rough play of a storyboard (ADR-010, Decision 3): code times the move into every key frame by the
 * words of its hint. What stays moves to its next place, what is new fades in, what leaves fades out;
 * the camera eases between the two frames' cameras over the whole move. When the place the animation has changes its size
 * (ADR-015), what stays gets no window and moves in step with that place's edge. Pure and deterministic.
 */

type Window = { start: number; end: number };
type States = Readonly<Record<string, ElementState>>;
/** A line the engine draws between two elements (a connector or a diagram line), by its id. */
type Lines = ReadonlyMap<string, { fromId: string; toId: string }>;

/** The windows of one rule: what leaves, what changes its box, what enters (fractions of the move). */
export interface RoughRow {
  leaving: Window;
  moving: Window;
  entering: Window;
  /** With `move` or `morph` among the words too: the window of what changes its box. */
  movingAlongside?: Window;
}

/** The windows by the words present, the first rule that applies: `cut`, `fade`, `replace`, `build`, otherwise. */
export const ROUGH_WINDOWS = {
  cut: { leaving: { start: 0, end: 0.5 }, moving: { start: 0, end: 1 }, entering: { start: 0.5, end: 1 } },
  fade: { leaving: { start: 0, end: 0.6 }, moving: { start: 0, end: 1 }, entering: { start: 0.4, end: 1 } },
  replace: { leaving: { start: 0, end: 0.5 }, moving: { start: 0.2, end: 1 }, entering: { start: 0.5, end: 1 } },
  build: { leaving: { start: 0, end: 0.3 }, moving: { start: 0, end: 0.5 }, movingAlongside: { start: 0.2, end: 1 }, entering: { start: 0.3, end: 1 } },
  otherwise: { leaving: { ...AREA_MOVE_WINDOWS.leaving }, moving: { start: 0.2, end: 1 }, entering: { start: 0.5, end: 1 } },
} as const satisfies Record<string, RoughRow>;

/** An element is seen above this opacity (as `areas/move-timing.ts`). */
const SEEN_OPACITY = 0.01;
/** A box that changes less than this (world units) on every side stays. */
const LEAST_CHANGE = 1;
/** Where the stagger of the entering elements ends. */
const STAGGER_END = 1;
/** The least share of the move a line that enters after its ends still has to draw in. */
const LEAST_LINE_SHARE = 0.1;
const NO_LINES: Lines = new Map();

const isSeen = (state: ElementState | undefined): boolean => state !== undefined && state.opacity > SEEN_OPACITY;
const boxChanged = (before: ElementState, after: ElementState): boolean => (['x', 'y', 'width', 'height'] as const).some((key) => Math.abs(after[key] - before[key]) >= LEAST_CHANGE);

type Role = 'leaving' | 'moving' | 'entering';

/** What one element does in the move, or null when it stays (or is seen on neither side). */
function roleOf(before: ElementState | undefined, after: ElementState | undefined): Role | null {
  const wasSeen = isSeen(before);
  const nowSeen = isSeen(after);
  if (wasSeen && !nowSeen) return 'leaving';
  if (!wasSeen && nowSeen) return 'entering';
  if (wasSeen && nowSeen && before !== undefined && after !== undefined && boxChanged(before, after)) return 'moving';
  return null;
}

/** The rule of the words present: the first that applies. */
function rowOf(moves: readonly HintMove[]): RoughRow {
  if (moves.includes('cut')) return ROUGH_WINDOWS.cut;
  if (moves.includes('fade')) return ROUGH_WINDOWS.fade;
  if (moves.includes('replace')) return ROUGH_WINDOWS.replace;
  if (moves.includes('build')) return ROUGH_WINDOWS.build;
  return ROUGH_WINDOWS.otherwise;
}

/** The moving window of a row by the words present (`build` with `move` or `morph`: its `movingAlongside`); none in a move in step. */
function movingWindow(row: RoughRow, { moves, isInStep }: MoveWords): Window | undefined {
  if (isInStep) return undefined;
  const alongside = moves.includes('move') || moves.includes('morph');
  return alongside && row.movingAlongside ? row.movingAlongside : row.moving;
}

/** The element and those it lies in, from the inside out. */
function withAncestors(id: string, parentOf: (id: string) => string | undefined): string[] {
  const ids = [id];
  for (let parent = parentOf(id); parent !== undefined && !ids.includes(parent); parent = parentOf(parent)) ids.push(parent);
  return ids;
}

/** The element's top ancestor (itself when it has no parent). */
const topOf = (id: string, parentOf: (id: string) => string | undefined): string => withAncestors(id, parentOf).at(-1) ?? id;

/** Top-level entering elements in reading order: top, then left, of the box after. */
function readingOrder(ids: readonly string[], after: States): string[] {
  return [...ids].sort((a, b) => (after[a]?.y ?? 0) - (after[b]?.y ?? 0) || (after[a]?.x ?? 0) - (after[b]?.x ?? 0) || (a < b ? -1 : a > b ? 1 : 0));
}

interface RoughParts {
  windows: Record<string, Window>;
  /** The entering top-level elements and their children, lines left out (their rough windows win when `build` is among the words). */
  entering: Set<string>;
}

/** What the windows of a move depend on beside its elements: its words, and whether its viewport changes size (`areaMoveTiming`). */
interface MoveWords {
  moves: readonly HintMove[];
  isInStep: boolean;
}

/** Whether an element moves in step with the viewport: without a window, from the first moment of the move to the last. */
type IsCarried = (id: string) => boolean;

/** The window of an element that moves in step. */
const WHOLE_MOVE: Window = { start: 0, end: 1 };

/** In a move in step: the element, or one it lies in, moves. */
function carriedIn({ isInStep }: MoveWords, before: States, after: States, parentOf: (id: string) => string | undefined): IsCarried {
  return (id) => isInStep && withAncestors(id, parentOf).some((each) => roleOf(before[each], after[each]) === 'moving');
}

/** The windows of a line's two ends that have one; an end that moves in step takes the whole move, one that stands still has none. */
function endWindows(line: { fromId: string; toId: string }, windows: Readonly<Record<string, Window>>, isCarried: IsCarried): Window[] {
  return [line.fromId, line.toId].flatMap((id) => windows[id] ?? (isCarried(id) ? WHOLE_MOVE : []));
}

/**
 * The window of a line that enters (its state follows its two ends): from the latest end of its ends' windows to 1,
 * so it draws once both ends are there; it starts at most `1 - LEAST_LINE_SHARE`, and never before either end starts.
 * Without windows on its ends: `fallback`.
 */
function lineWindow(line: { fromId: string; toId: string }, windows: Readonly<Record<string, Window>>, fallback: Window, isCarried: IsCarried): Window {
  const ends = endWindows(line, windows, isCarried);
  if (ends.length === 0) return { ...fallback };
  const latestEnd = Math.max(...ends.map((each) => each.end));
  const latestStart = Math.max(...ends.map((each) => each.start));
  return { start: Math.max(Math.min(latestEnd, 1 - LEAST_LINE_SHARE), latestStart), end: 1 };
}

/** Under `build`: a line with an engine window keeps its end and starts no earlier than either end's final window starts. */
function builtLineWindow(line: { fromId: string; toId: string }, windows: Readonly<Record<string, Window>>, engine: Window, isCarried: IsCarried): Window {
  const ends = endWindows(line, windows, isCarried);
  const start = Math.max(engine.start, ...ends.map((each) => each.start));
  return { start, end: start < engine.end ? engine.end : 1 };
}

/** The windows of the top-level elements, by their role and the words present. Lines that enter never join the `build` stagger: they follow their ends. */
function topWindows(words: MoveWords, roles: ReadonlyMap<string, Role>, after: States, lines: Lines, isCarried: IsCarried): Record<string, Window> {
  const { moves } = words;
  const row = rowOf(moves);
  const windows: Record<string, Window> = {};
  const entering: string[] = [];
  const enteringLines: string[] = [];
  for (const [id, role] of roles) {
    if (role === 'entering') {
      (lines.has(id) ? enteringLines : entering).push(id);
      continue;
    }
    const window = role === 'leaving' ? row.leaving : movingWindow(row, words);
    if (window !== undefined) windows[id] = { ...window };
  }
  const placed = moves.includes('build')
    ? { ...windows, ...stagger(readingOrder(entering, after), row.entering.start, STAGGER_END) }
    : { ...windows, ...Object.fromEntries(entering.map((id) => [id, { ...row.entering }])) };
  for (const id of enteringLines) {
    const line = lines.get(id);
    if (line) placed[id] = lineWindow(line, placed, row.entering, isCarried);
  }
  return placed;
}

function roughParts(words: MoveWords, before: States, after: States, parentOf: (id: string) => string | undefined, lines: Lines): RoughParts {
  const ids = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const roles = new Map<string, Role>();
  for (const id of ids) {
    const role = parentOf(id) === undefined ? roleOf(before[id], after[id]) : null;
    if (role !== null) roles.set(id, role);
  }
  const top = topWindows(words, roles, after, lines, carriedIn(words, before, after, parentOf));
  const windows: Record<string, Window> = {};
  const entering = new Set<string>();
  for (const id of ids) {
    const ancestor = topOf(id, parentOf);
    const window = top[ancestor] ?? (ancestor === id ? undefined : childWindow(words, before[id], after[id]));
    if (window !== undefined) windows[id] = { start: window.start, end: window.end };
    if (roles.get(ancestor) === 'entering' && !lines.has(ancestor)) entering.add(id);
  }
  return { windows, entering };
}

/** A child whose top ancestor has no window keeps its own: the window of its own role, unstaggered. */
function childWindow(words: MoveWords, before: ElementState | undefined, after: ElementState | undefined): Window | undefined {
  const role = roleOf(before, after);
  if (role === null) return undefined;
  const row = rowOf(words.moves);
  return role === 'moving' ? movingWindow(row, words) : row[role];
}

/**
 * The windows code gives a move by the words of its hint, for the elements without a parent; each child takes its top
 * ancestor's window when that one has one (else the window of its own role). Camera words and `count` add no window.
 * A line (`lines`: connectors and diagram lines) that enters never joins the `build` stagger; it draws once both its ends are there.
 */
export function roughTiming(moves: readonly HintMove[], before: States, after: States, parentOf: (id: string) => string | undefined, lines: Lines = NO_LINES): Record<string, Window> {
  return roughParts({ moves, isInStep: false }, before, after, parentOf, lines).windows;
}

const isCodeMade = (transition: Transition): boolean => transition.id.startsWith('kf-');

/**
 * One code-made transition timed by its frame's hint words; the engine's windows win, except for what enters in a
 * `build` (lines left out). A line that enters is timed last, from the final windows of its two ends: without an engine
 * window it draws once both ends are done (`lineWindow`); under `build`, one with an engine window keeps its end and
 * starts no earlier than either end starts (`builtLineWindow`), so it never shows while an end is unseen.
 */
function timedMove(transition: Transition, snapshots: ReadonlyMap<string, Snapshot>, words: MoveWords, parentOf: (id: string) => string | undefined, lines: Lines): Transition {
  const before = snapshots.get(transition.fromSnapshotId);
  const after = snapshots.get(transition.toSnapshotId);
  if (!before || !after) return transition;
  const { windows, entering } = roughParts(words, before.states, after.states, parentOf, lines);
  const engine: Record<string, TimingWindow> = transition.timing ?? {};
  const isBuild = words.moves.includes('build');
  const isCarried = carriedIn(words, before.states, after.states, parentOf);
  const timing: Record<string, TimingWindow> = { ...windows, ...engine };
  if (isBuild) for (const id of entering) if (windows[id]) timing[id] = windows[id];
  for (const [id, line] of lines) {
    const own = windows[id];
    if (own === undefined || isSeen(before.states[id]) || !isSeen(after.states[id])) continue;
    const engineWindow = engine[id];
    if (engineWindow === undefined) timing[id] = lineWindow(line, timing, own, isCarried);
    else if (isBuild) timing[id] = builtLineWindow(line, timing, engineWindow, isCarried);
  }
  if (Object.keys(timing).length === 0) return transition;
  return { ...transition, timing };
}

/** The project with every code-made transition (`kf-<to>`) timed by its frame's hint words (`FALLBACK_MOVES` without a hint that reads). Never mutates. */
export function withRoughTiming(project: Project, read: Pick<KeyFramesRead, 'hints'>): Project {
  const snapshots = new Map(project.story.snapshots.map((snapshot) => [snapshot.id, snapshot]));
  const views = projectViews(project);
  const isInStep = ({ fromSnapshotId, toSnapshotId, ease = 'settle' }: Transition): boolean => {
    const [from, to] = [snapshots.get(fromSnapshotId), snapshots.get(toSnapshotId)];
    return from !== undefined && to !== undefined && moveView(views, from, to, 0, ease).isResized;
  };
  const parents = new Map(project.story.elements.map((element) => [element.id, element.parentId]));
  const parentOf = (id: string): string | undefined => parents.get(id);
  const lines: Lines = new Map(project.story.elements.flatMap((element) => (element.content.kind === 'connector' ? [[element.id, { fromId: element.content.fromId, toId: element.content.toId }] as const] : [])));
  const transitions = project.story.transitions.map((transition) => {
    if (!isCodeMade(transition)) return transition;
    const moves = read.hints[transition.toSnapshotId]?.moves ?? FALLBACK_MOVES;
    return timedMove(transition, snapshots, { moves, isInStep: isInStep(transition) }, parentOf, lines);
  });
  return { ...project, story: { ...project.story, transitions } };
}
