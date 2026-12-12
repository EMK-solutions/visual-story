import { interpolateElementState } from '../interpolate';
import { childrenOf, resolveWorldStates, toWorld } from '../nesting';
import type { Element, ElementState } from '../types';
import { fullStates, type StoryDraft } from './builder';
import { childLayout, roomElements } from './children';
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
    if (kind === 'group' && shapes[id]?.variant !== undefined) throw new Error(`"place": "${id}" is a group, and only a card has a "variant"`);
  }
  return Object.keys(shapes).length === 0 ? elements : elements.map((element) => (shapes[element.id] ? { ...element, content: reshaped(element.content, shapes[element.id] as PlaceShape) } : element));
}

function reshaped(content: Element['content'], shape: PlaceShape): Element['content'] {
  if (content.kind === 'card') {
    const { width: _width, height: _height, ...rest } = content;
    const { layout: _layout, ...size } = shape;
    return { ...rest, ...size };
  }
  if (content.kind !== 'group') return content;
  const { width: _width, height: _height, layout: _layout, ...rest } = content;
  const { variant: _variant, ...own } = shape;
  return { ...rest, ...own };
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
    const steps = Array.from({ length: CROSSING_STEPS }, (_, step) => (step + 1) / (CROSSING_STEPS + 1));
    const meets = steps.some((t) => {
      const shown = staying.map((child) => shrunk(at(child, t)));
      return shown.some((box, index) => shown.slice(index + 1).some((other) => overlaps(box, other)));
    });
    const title = parent?.content.kind === 'group' ? [parent.content.titleId, parent.content.iconId] : [];
    return meets ? staying.filter((child) => !title.includes(child)) : [];
  });
}

/** Moments of a move looked at, and the overlap that does not count, in design pixels. */
const CROSSING_STEPS = 24;
const CROSSING_SLACK = 1;

const shrunk = (box: ElementState): ElementState => ({ ...box, width: box.width - CROSSING_SLACK, height: box.height - CROSSING_SLACK });

function isShifted(before: ElementState | undefined, after: ElementState | undefined): boolean {
  if (!before || !after || before.detached || before.opacity === 0) return false;
  return (['x', 'y', 'width', 'height'] as const).some((side) => Math.abs(before[side] - after[side]) > SAME_SHARE);
}
