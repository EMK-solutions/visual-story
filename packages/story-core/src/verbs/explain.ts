import { arrangeBoxes, arrangeInside, bounds, center, contains, inset, type Box, type Size } from './arrange';
import { commitStill, fullStates, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { FADE_FIRST_HOLD_SECONDS } from './fade-first';
import {
  assertDistinct,
  assertOrigin,
  canShrink,
  entryBoxes,
  revealKind,
  fitCamera,
  groupSizes,
  resolveEnter,
  stageIn,
  staggerWindows,
  stillTitle,
  type EnterFields,
  type RevealKeys,
} from './common';
import type { LinkStyle, PlaceLink } from './geometry/types';
import type { Camera, ConnectorRoute, Element, ElementState, TimingWindow, TransitionEase } from '../types';

/**
 * Where the children of an explained item go, relative to it.
 * - `around`: a ring around the main item.
 * - `right` / `left`: a column beside it. `below` / `above`: a row under or over it.
 * - `sides`: split between a left and a right column. `ends`: split above and below.
 * - `columns`: under the main item, in a left and a right column (`split` children on the left;
 *   omitted, half). With every child on the left, one column under the main item.
 */
export type ExplainLayout = 'around' | 'right' | 'left' | 'below' | 'above' | 'sides' | 'ends' | 'columns';

/** Where the main item moves first, inside the view. Omitted: it stays where it is. */
export type MainPlace = 'center' | 'left' | 'right' | 'top' | 'bottom';

/**
 * A main item is explained by its parts: the children appear next to it in a
 * layout, by default emerging from it, with a line from it to each child.
 */
export interface ExplainStep extends EnterFields {
  main: string;
  children: string[];
  layout: ExplainLayout;
  /** With `columns` or `sides`: how many children go in the first column. Omitted: half, rounded up. */
  split?: number;
  mainAt?: MainPlace;
  /**
   * When `mainAt` moves the main item, it first moves there alone, in a short
   * silent interim snapshot; the children come after it has settled.
   */
  settleFirst?: boolean;
  /** One line per child; each child gets its own beat. */
  lines?: string[];
  /** With `together`: one line for one beat where the children appear one after another. */
  line?: string;
  together?: boolean;
  /** One child per beat: which beats are key snapshots. Omitted means `last`. */
  keys?: RevealKeys;
  /** Draw a line from the main item to each child. Omitted means true. */
  connect?: boolean;
  /** How the lines run: `elbow` (horizontal and vertical segments, like an org chart) or `straight` (default). */
  route?: ConnectorRoute;
  titles?: string[];
  title?: string;
  size?: Size;
  seconds?: number;
  ease?: TransitionEase;
}

/** Space between the main item and its children, as a share of the view's width. */
const LAYOUT_GAP = 0.06;
/** In one beat, the main item moves first, then the children follow inside this span. */
const MAIN_WINDOW: TimingWindow = { start: 0, end: 0.45 };
const CHILDREN_SPAN = { from: 0.3, to: 0.85, overlap: 0.5 };
/** How far into a child's window its line starts drawing. */
const LINK_DELAY = 0.6;

export function explain(draft: StoryDraft, step: ExplainStep): StoryDraft {
  const still = requireStill(draft, 'explain');
  requireElement(draft, step.main);
  const mainNow = still.states[step.main];
  if (!mainNow || !isVisible(still, step.main)) throw new Error(`"explain": "${step.main}" is not on screen`);
  assertUpright(draft, step.main);
  assertDistinct(step.children, 'explain');
  for (const id of step.children) {
    requireElement(draft, id);
    if (id === step.main) throw new Error(`"explain": "${id}" cannot explain itself`);
    if (isVisible(still, id)) throw new Error(`"explain": "${id}" is already on screen`);
  }
  assertLines(step);
  const enter = resolveEnter(step, { from: step.main, style: 'pop' });
  assertOrigin(still.states, enter.from, 'explain');

  const main = step.mainAt ? placeMain(mainNow, still.camera, step.mainAt) : mainNow;
  const cells = layoutChildren(draft, still.camera, main, step);
  const moved = main.x !== mainNow.x || main.y !== mainNow.y;
  const move = { seconds: step.seconds ?? 1.2, ease: step.ease ?? 'settle', path: 'straight' as const };
  const settled = step.settleFirst && moved ? settleMain(draft, step.main, main, move) : draft;
  const mainMoves = moved && settled === draft;
  const withLinks = step.connect === false ? settled : addLinks(settled, step.main, step.children, step.route);

  if (step.together) {
    const windows = staggerWindows(step.children, CHILDREN_SPAN);
    const states = { ...still.states, [step.main]: main, ...cells };
    return commitStill(withLinks, {
      title: stillTitle(withLinks, [step.main], withLinks.title, step.title),
      line: togetherLine(step),
      states,
      camera: fitCamera(still.camera, [main, ...Object.values(cells)], withLinks.frame, 'explain'),
      park: entryBoxes(step.children, states, enter, { camera: still.camera, boxOf: originBox(still.states, step.main, main) }),
      timing: { ...(mainMoves ? { [step.main]: MAIN_WINDOW } : {}), ...windows, ...linkWindows(step, windows) },
      move: { ...move, seconds: step.seconds ?? 1.8 },
    });
  }

  let next = withLinks;
  step.children.forEach((id, index) => {
    const current = requireStill(next, 'explain');
    const shown = step.children.slice(0, index + 1);
    const placed: Record<string, ElementState> = {};
    for (const child of shown) {
      const cell = cells[child];
      if (cell) placed[child] = cell;
    }
    const states = { ...current.states, [step.main]: main, ...placed };
    const first = index === 0 && mainMoves;
    const windows: Record<string, TimingWindow> = first ? { [step.main]: MAIN_WINDOW, [id]: { start: 0.3, end: 1 } } : {};
    next = commitStill(next, {
      title: stillTitle(next, [id], next.title, step.titles?.[index]),
      line: step.lines?.[index] ?? '',
      states,
      camera: fitCamera(current.camera, [main, ...Object.values(placed)], next.frame, 'explain'),
      park: entryBoxes([id], states, enter, { camera: current.camera, boxOf: originBox(current.states, step.main, main) }),
      timing: windows,
      move,
      kind: revealKind(step.keys, index, step.children.length),
    });
  });
  return next;
}

/** The main item is taken off its composite. A part of a map that is tipped back would stand up on it, as the only one. */
function assertUpright(draft: StoryDraft, mainId: string): void {
  const { parentId } = requireElement(draft, mainId);
  const states = fullStates(draft);
  if (parentId == null || states[mainId]?.detached === true || (states[parentId]?.tilt ?? 0) === 0) return;
  throw new Error(`"explain": "${mainId}" lies on "${parentId}", which is tipped back, and would stand up on it; lay the map flat first ("tilt" with "to": 0), or send the country to a corner ("decompose" with "into": "corner") and explain it there`);
}

/** The main item moves to its place alone, in a silent interim snapshot. */
function settleMain(draft: StoryDraft, mainId: string, main: ElementState, move: { seconds: number; ease: TransitionEase; path: 'straight' }): StoryDraft {
  const still = requireStill(draft, 'explain');
  return commitStill(draft, {
    title: `${stillTitle(draft, [mainId], draft.title)} · settle`,
    line: '',
    hold: FADE_FIRST_HOLD_SECONDS,
    kind: 'interim',
    states: { ...still.states, [mainId]: main },
    camera: still.camera,
    move,
  });
}

/**
 * The id of a line the engine adds. An arrow, the default, has none of the suffixes, so a
 * plain line and an arrow between the same two elements are two lines, and one leaves as
 * the other comes.
 */
export function linkId(fromId: string, toId: string, { arrow = 'end', route }: LinkStyle = {}): string {
  return `${fromId}--${toId}${route === 'elbow' ? '--elbow' : ''}${arrow === 'none' ? '--line' : ''}`;
}

/** Whether the engine added this line: its id says where it goes. The elbows of `explain` have the id of an arrow. */
export function isEngineLink({ id, content }: Element): boolean {
  return content.kind === 'connector' && (id === linkId(content.fromId, content.toId) || id === linkId(content.fromId, content.toId, { arrow: content.arrow ?? 'none', ...(content.route === 'elbow' ? { route: 'elbow' } : {}) }));
}

/** With `together`, one line; `lines` holding exactly one sentence means the same. */
function togetherLine(step: ExplainStep): string {
  return step.line ?? (step.lines?.length === 1 ? step.lines[0] : undefined) ?? '';
}

function assertLines(step: ExplainStep): void {
  if (step.together) {
    if (togetherLine(step)) return;
    const count = step.lines?.length ?? 0;
    throw new Error(
      count > 1
        ? `"explain" with "together" is one beat: replace "lines" (${count} sentences) with one "line" string, or remove "together" and give one line per child`
        : '"explain" with "together" needs one "line": add "line": "<one sentence>" to this step',
    );
  }
  const lines = step.lines ?? [];
  if (lines.length !== step.children.length) {
    throw new Error(`"explain" has ${step.children.length} children and ${lines.length} lines; give one line per child, or use "together" with one "line"`);
  }
}

/** The main item's box in the new still is where children emerge from. */
function originBox(states: Record<string, ElementState>, mainId: string, main: ElementState) {
  return (id: string): ElementState | undefined => (id === mainId ? main : states[id]);
}

function placeMain(box: ElementState, camera: Camera, place: MainPlace): ElementState {
  const stage = stageIn(camera);
  const middle = center(stage);
  const centred = { x: middle.x - box.width / 2, y: middle.y - box.height / 2 };
  switch (place) {
    case 'center':
      return { ...box, ...centred };
    case 'left':
      return { ...box, x: stage.x, y: centred.y };
    case 'right':
      return { ...box, x: stage.x + stage.width - box.width, y: centred.y };
    case 'top':
      return { ...box, x: centred.x, y: stage.y };
    case 'bottom':
      return { ...box, x: centred.x, y: stage.y + stage.height - box.height };
  }
}

/** Entering children may shrink to this share of their size so the picture fits the view without zooming out. */
const MIN_FIT_SCALE = 0.6;

/**
 * The children's boxes. When they would spill out of the view, the entering
 * children shrink (down to `MIN_FIT_SCALE`) before the camera has to zoom out,
 * so the main item and the cards keep their reading size.
 */
function layoutChildren(draft: StoryDraft, camera: Camera, main: ElementState, step: ExplainStep): Record<string, ElementState> {
  const view = inset(camera, 0.02);
  let cells = placeChildren(draft, camera, main, step, 1);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const used = bounds([main, ...Object.values(cells)]);
    if (!used || contains(view, used)) return cells;
    const scale = Math.max(MIN_FIT_SCALE, Math.min(view.width / used.width, view.height / used.height) * 0.97);
    const next = placeChildren(draft, camera, main, step, scale);
    if (scale <= MIN_FIT_SCALE) return next;
    cells = next;
  }
  return cells;
}

function placeChildren(draft: StoryDraft, camera: Camera, main: ElementState, step: ExplainStep, scale: number): Record<string, ElementState> {
  const sizes = scaledSizes(groupSizes(draft, step.children, camera, step.size), scale);
  const shrink = canShrink(draft, step.children);
  const gap = camera.width * LAYOUT_GAP;
  const stage = stageIn(camera);
  const cell = largest(sizes);
  if (step.layout === 'around') return arrangeBoxes(step.children, 'cycle', { stage, sizes, hub: main });
  const half = Math.min(step.children.length, Math.max(0, step.split ?? Math.ceil(step.children.length / 2)));
  const first = step.children.slice(0, half);
  const second = step.children.slice(half);
  switch (step.layout) {
    case 'right':
    case 'left':
      return arrangeInside(step.children, 'column', { stage: band(step.layout, main, stage, gap, cell), sizes, shrink });
    case 'below':
    case 'above':
      return arrangeInside(step.children, 'row', { stage: band(step.layout, main, stage, gap, cell), sizes, shrink });
    case 'sides':
      return {
        ...arrangeInside(first, 'column', { stage: band('left', main, stage, gap, cell), sizes, shrink }),
        ...arrangeInside(second, 'column', { stage: band('right', main, stage, gap, cell), sizes, shrink }),
      };
    case 'columns':
      return columnsBelow(first, second, { stage: band('below', main, stage, gap, cell), sizes, shrink, gap });
    case 'ends':
      return {
        ...arrangeInside(first, 'row', { stage: band('above', main, stage, gap, cell), sizes, shrink }),
        ...arrangeInside(second, 'row', { stage: band('below', main, stage, gap, cell), sizes, shrink }),
      };
  }
}

/**
 * The band on one side of the main item, centred on it across, running to the
 * stage's edge. It is never thinner than one child, so a main item near the edge
 * pushes the children past it and the camera widens.
 */
function band(side: 'right' | 'left' | 'below' | 'above', main: Box, stage: Box, gap: number, cell: Size): Box {
  const middle = center(main);
  if (side === 'right' || side === 'left') {
    const y = middle.y - stage.height / 2;
    if (side === 'right') {
      const x = main.x + main.width + gap;
      return { x, y, width: Math.max(stage.x + stage.width - x, cell.width), height: stage.height };
    }
    const right = main.x - gap;
    const width = Math.max(right - stage.x, cell.width);
    return { x: right - width, y, width, height: stage.height };
  }
  const x = middle.x - stage.width / 2;
  if (side === 'below') {
    const y = main.y + main.height + gap;
    return { x, y, width: stage.width, height: Math.max(stage.y + stage.height - y, cell.height) };
  }
  const bottom = main.y - gap;
  const height = Math.max(bottom - stage.y, cell.height);
  return { x, y: bottom - height, width: stage.width, height };
}

/** Two columns side by side in the band under the main item; one centred column when the second is empty. */
function columnsBelow(
  first: string[],
  second: string[],
  options: { stage: Box; sizes: Record<string, Size>; shrink: boolean; gap: number },
): Record<string, ElementState> {
  const { stage, sizes, shrink, gap } = options;
  if (second.length === 0) return arrangeInside(first, 'column', { stage, sizes, shrink });
  const width = (stage.width - gap) / 2;
  return {
    ...arrangeInside(first, 'column', { stage: { ...stage, width }, sizes, shrink }),
    ...arrangeInside(second, 'column', { stage: { ...stage, x: stage.x + width + gap, width }, sizes, shrink }),
  };
}

function scaledSizes(sizes: Record<string, Size>, scale: number): Record<string, Size> {
  if (scale >= 1) return sizes;
  return Object.fromEntries(Object.entries(sizes).map(([id, size]) => [id, { width: size.width * scale, height: size.height * scale }]));
}

function largest(sizes: Record<string, Size>): Size {
  const block = bounds(Object.values(sizes).map((size) => ({ x: 0, y: 0, ...size })));
  return block ? { width: block.width, height: block.height } : { width: 0, height: 0 };
}

/** The draft with a line from the main element to each child that has none yet. */
export function addLinks(before: StoryDraft, mainId: string, children: readonly string[], route?: ConnectorRoute): StoryDraft {
  const draft = releaseDrawn(before, children.map((child) => linkId(mainId, child)));
  const known = new Set(draft.elements.map((element) => element.id));
  const links: Element[] = children
    .filter((child) => !known.has(linkId(mainId, child)))
    .map((child) => ({ id: linkId(mainId, child), content: { kind: 'connector', fromId: mainId, toId: child, arrow: 'end', ...(route === 'elbow' ? { route } : {}) } }));
  return links.length === 0 ? draft : { ...draft, elements: [...draft.elements, ...links] };
}

/** The draft with one line of a picture, if it has none of that style yet. */
export function addLink(before: StoryDraft, link: PlaceLink): StoryDraft {
  const { from, to, arrow, route } = link;
  const id = linkId(from, to, link);
  const draft = releaseDrawn(before, [id]);
  if (draft.elements.some((element) => element.id === id)) return draft;
  return { ...draft, elements: [...draft.elements, { id, content: { kind: 'connector', fromId: from, toId: to, arrow, ...(route ? { route } : {}) } }] };
}

/** Lines among `ids` that `place` took away may draw again. One that never drew waits for its `connect` step. */
function releaseDrawn(draft: StoryDraft, ids: readonly string[]): StoryDraft {
  const wasDrawn = (id: string): boolean => draft.snapshots.some(({ states }) => (states[id]?.draw ?? 0) > 0);
  const released = new Set(ids.filter((id) => draft.held.has(id) && wasDrawn(id)));
  return released.size === 0 ? draft : { ...draft, held: new Set([...draft.held].filter((id) => !released.has(id))) };
}

function linkWindows(step: ExplainStep, windows: Record<string, TimingWindow>): Record<string, TimingWindow> {
  if (step.connect === false) return {};
  const links: Record<string, TimingWindow> = {};
  for (const child of step.children) {
    const window = windows[child];
    if (!window) continue;
    const start = window.start + (window.end - window.start) * LINK_DELAY;
    links[linkId(step.main, child)] = { start, end: Math.min(1, Math.max(start + 0.15, window.end + 0.15)) };
  }
  return links;
}
