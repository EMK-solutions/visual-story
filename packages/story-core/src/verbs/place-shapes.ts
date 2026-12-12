import { interpolateElementState } from '../interpolate';
import { childrenOf, resolveWorldStates, toWorld } from '../nesting';
import type { Element, ElementState } from '../types';
import type { Box } from './arrange';
import { fullStates, type StoryDraft } from './builder';
import { childLayout, naturalSize, roomElements } from './children';
import { overlaps } from './free-space';
import type { FormChange } from './place-forms';
import type { PlacePicture, PlaceShape } from './place-types';
import { descendants } from './regroup';

/** Shares of a parent closer than this are the same. */
const SAME_SHARE = 1e-6;

/** The elements with the natural shapes a picture gives its groups and cards. A shape replaces the one in the content. */
export function withShapes(elements: readonly Element[], shapes: Readonly<Record<string, PlaceShape>> = {}): readonly Element[] {
  for (const id of Object.keys(shapes)) {
    const element = elements.find((each) => each.id === id);
    if (!element) throw new Error(`Unknown element "${id}"`);
    const { kind } = element.content;
    if (kind !== 'card' && kind !== 'group') throw new Error(`"place": "${id}" is a ${kind}, and only a card or a group takes a shape`);
    if (kind === 'card' && shapes[id]?.layout !== undefined) throw new Error(`"place": "${id}" is a card, and only a group has a "layout" for its children`);
    if (kind === 'group' && (shapes[id]?.isCaptionOneLine || shapes[id]?.isFlagUnder)) throw new Error(`"place": "${id}" is a group, and only a card has a caption or a flag`);
    if (kind === 'group' && shapes[id]?.variant !== undefined) throw new Error(`"place": "${id}" is a group, and only a card has a "variant"`);
  }
  return Object.keys(shapes).length === 0 ? elements : elements.map((element) => (shapes[element.id] ? { ...element, content: reshaped(element.content, shapes[element.id] as PlaceShape) } : element));
}

function reshaped(content: Element['content'], shape: PlaceShape): Element['content'] {
  if (content.kind === 'card') {
    const { width: _width, height: _height, isCaptionOneLine: _isCaptionOneLine, isFlagUnder: _isFlagUnder, ...rest } = content;
    const { layout: _layout, ...size } = shape;
    return { ...rest, ...size };
  }
  if (content.kind !== 'group') return content;
  const { width: _width, height: _height, layout: _layout, ...rest } = content;
  const { variant: _variant, isCaptionOneLine: _isCaptionOneLine, isFlagUnder: _isFlagUnder, ...own } = shape;
  return { ...rest, ...own };
}

/** Cards closer than this to their neighbour look like one, as a share of the distance between their middles. */
const NEIGHBOUR_GAP = 0.08;

/**
 * Cards that stay where they are, unlisted, and get another shape: each keeps its
 * middle, at the largest scale up to its own at which none comes near its neighbour.
 * `target`: the draft with the new shapes.
 */
export function reshapedInPlace(draft: StoryDraft, target: StoryDraft, staying: Readonly<Record<string, ElementState>>, shapes: Readonly<Record<string, PlaceShape>> = {}): Record<string, ElementState> {
  const sizes = Object.keys(staying).flatMap((id) => {
    const [was, next] = [draft, target].map(({ elements }) => elements.find((each) => each.id === id));
    return shapes[id] && was && next ? [{ id, box: staying[id] as ElementState, was: naturalSize(was, draft.elements), next: naturalSize(next, target.elements) }] : [];
  });
  const middle = ({ x, width }: ElementState): number => x + width / 2;
  const pitch = (box: ElementState): number => Math.min(...sizes.flatMap((other) => (other.box === box || Math.abs(other.box.y - box.y) > box.height / 2 ? [] : [Math.abs(middle(other.box) - middle(box))])), Infinity);
  const scale = Math.min(...sizes.flatMap(({ box, was, next }) => [box.width / was.width, (Math.max(box.width, pitch(box) === Infinity ? 0 : pitch(box)) * (1 - NEIGHBOUR_GAP)) / next.width]));
  return Object.fromEntries(sizes.map(({ id, box, next }) => {
    const size = { width: next.width * scale, height: next.height * scale };
    return [id, { ...box, ...size, x: middle(box) - size.width / 2, y: box.y + (box.height - size.height) / 2 }];
  }));
}

/** With `room: 'picture'`: the children of the listed groups that come in a later picture, so there is no place for them yet. */
export function laterChildren(draft: StoryDraft, picture: PlacePicture, forms: Readonly<Record<string, FormChange>>, children: readonly string[]): string[] {
  if (picture.room !== 'picture') return [];
  return Object.entries(forms).flatMap(([id, { to }]) =>
    to === 'container' ? childrenOf(draft.elements, id).map((child) => child.id).filter((child) => draft.held.has(child) && !children.includes(child)) : [],
  );
}

/** What shows in the groups and cards that stay and gets another place in them, because the group has another shape or other children. `target`: the draft of the finished picture. */
export function shiftedParts(draft: StoryDraft, target: StoryDraft, forms: Readonly<Record<string, FormChange>>): string[] {
  const now = fullStates(draft);
  return Object.entries(forms).flatMap(([id, { from, to }]) => {
    const isCard = to === 'whole' && from === 'whole' && target.elements.find((each) => each.id === id)?.content.kind === 'card';
    if (from === null || (to !== 'container' && to !== 'box' && !isCard)) return [];
    return [id, ...descendants(draft, [id])].flatMap((owner) => {
      const parent = target.elements.find((each) => each.id === owner);
      if (!parent || childrenOf(target.elements, owner).length === 0) return [];
      const next = childLayout(parent, roomElements(target, parent), undefined, target.gone);
      return Object.keys(next).filter((child) => isShifted(now[child], next[child]));
    });
  });
}

/**
 * The children that stay in a kept group but would pass over each other on the way to
 * their new places: a column that becomes a grid, say. `shifted`: what moves in its
 * group; `boxes`: the final boxes of the picture. All such children of a group count.
 */
export function crossingParts(draft: StoryDraft, target: StoryDraft, shifted: readonly string[], boxes: Readonly<Record<string, ElementState>>): string[] {
  const now = fullStates(draft);
  const world = resolveWorldStates(draft.elements, now);
  const parentOf = (id: string): string | undefined => draft.elements.find((each) => each.id === id)?.parentId;
  const groups = [...new Set(shifted.flatMap((id) => parentOf(id) ?? []))].filter((id) => world[id] && boxes[id]);
  return groups.flatMap((id) => {
    const parent = target.elements.find((each) => each.id === id);
    if (parent?.content.kind === 'card') return [];
    const next = parent ? childLayout(parent, roomElements(target, parent), undefined, target.gone) : {};
    const staying = Object.keys(next).filter((child) => (now[child]?.opacity ?? 0) > 0 && !now[child]?.detached);
    const at = (child: string, t: number): ElementState => toWorld(interpolateElementState(now[child] as ElementState, next[child] as ElementState, t), interpolateElementState(world[id] as ElementState, boxes[id] as ElementState, t));
    const meets = CROSSING_TIMES.some((t) => {
      const shown = staying.map((child) => shrunk(at(child, t)));
      return shown.some((box, index) => shown.slice(index + 1).some((other) => overlaps(box, other)));
    });
    const title = parent?.content.kind === 'group' ? [parent.content.titleId, parent.content.iconId] : [];
    return meets ? staying.filter((child) => !title.includes(child)) : [];
  });
}

/**
 * The elements that would pass through another one on the way to their new places,
 * such as one of two boxes that swap sides. As few as it takes: the others move.
 */
export function swappingElements(draft: StoryDraft, boxes: Readonly<Record<string, ElementState>>): string[] {
  const now = draft.current?.states ?? {};
  const ids = Object.keys(boxes).filter((id) => (now[id]?.opacity ?? 0) > 0);
  const at = (id: string, t: number): ElementState => interpolateElementState(now[id] as ElementState, boxes[id] as ElementState, t);
  const moves = (id: string): boolean => isShiftedBy(at(id, 0), at(id, 1), CROSSING_SLACK);
  const isOver = (a: string, b: string, t: number): boolean => coverage(at(a, t), at(b, t)) > CROSSING_SHARE;
  const pairs = ids.flatMap((a, index) =>
    ids.slice(index + 1).flatMap((b): Array<[string, string]> => (!isOver(a, b, 0) && !isOver(a, b, 1) && CROSSING_TIMES.some((t) => isOver(a, b, t)) ? [[a, b]] : [])),
  );
  const chosen: string[] = [];
  for (let left = pairs; left.length > 0; left = left.filter((pair) => !pair.includes(chosen.at(-1) as string))) {
    const meets = (id: string): number => left.filter((pair) => pair.includes(id)).length;
    chosen.push(left.flat().filter(moves).reduce((best, id) => (meets(id) >= meets(best) ? id : best)));
  }
  return chosen;
}

/** How much of the smaller box the two share. */
function coverage(a: Box, b: Box): number {
  const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return across > 0 && down > 0 ? (across * down) / Math.min(a.width * a.height, b.width * b.height) : 0;
}

/** Moments of a move looked at, and the overlap that does not count, in design pixels. */
const CROSSING_STEPS = 24;
const CROSSING_SLACK = 1;
const CROSSING_TIMES = Array.from({ length: CROSSING_STEPS }, (_, step) => (step + 1) / (CROSSING_STEPS + 1));
/** Elements that cover more of the smaller one than this pass through each other. */
const CROSSING_SHARE = 0.25;

const shrunk = (box: ElementState): ElementState => ({ ...box, width: box.width - CROSSING_SLACK, height: box.height - CROSSING_SLACK });

function isShifted(before: ElementState | undefined, after: ElementState | undefined): boolean {
  if (!before || !after || before.detached || before.opacity === 0) return false;
  return isShiftedBy(before, after, SAME_SHARE);
}

const isShiftedBy = (before: Box, after: Box, slack: number): boolean => (['x', 'y', 'width', 'height'] as const).some((side) => Math.abs(before[side] - after[side]) > slack);
