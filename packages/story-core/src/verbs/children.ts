import { canHaveChildren, kindSpec, kindTitle } from '../kinds';
import { measureLayout } from '../layout';
import { childrenOf, parentOrder, toRelative } from '../nesting';
import type { CardVariant, Element, ElementState, FrameLayout, GroupLayout } from '../types';
import type { Size } from './arrange';

/** Room around a group's children and between them, in design pixels at natural size. */
const GROUP_PADDING = 28;
const GROUP_GAP = 20;
/** Height of the band that holds a group's title child. */
const TITLE_BAND = 72;
/** A group is never narrower than this, so its title has room. */
const GROUP_MIN_WIDTH = 360;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A composite at its natural size, and its children's boxes inside it (from its top-left corner). */
export interface CompositeLayout {
  size: Size;
  boxes: Record<string, Box>;
}

/**
 * Natural size of an element: a leaf's base size, or the size a composite needs so
 * that every child keeps its own natural size. There is no fixed size for a group:
 * it grows with its children, so cards inside it are never squeezed.
 */
export function naturalSize(element: Element, elements: readonly Element[]): Size {
  const children = childrenOf(elements, element.id);
  if (!canHaveChildren(element.content) || children.length === 0) return kindSpec(element.content.kind).baseSize;
  return compositeLayout(element, elements).size;
}

/** A composite's natural size and the boxes of its children inside it. */
export function compositeLayout(parent: Element, elements: readonly Element[]): CompositeLayout {
  const children = childrenOf(elements, parent.id);
  if (parent.content.kind === 'card') return cardLayout(parent.content.variant, parent, children);
  const titleId = parent.content.kind === 'group' ? parent.content.titleId : undefined;
  const layout = parent.content.kind === 'group' ? (parent.content.layout ?? 'column') : 'column';
  return groupLayout(children, titleId, layout, elements);
}

function groupLayout(
  children: readonly Element[],
  titleId: string | undefined,
  layout: GroupLayout,
  elements: readonly Element[],
): CompositeLayout {
  const title = children.find((child) => child.id === titleId);
  const body = children.filter((child) => child !== title);
  const sizes = body.map((child) => naturalSize(child, elements));
  const columns = layout === 'column' ? 1 : layout === 'row' ? Math.max(body.length, 1) : Math.ceil(Math.sqrt(body.length));
  const rows = Math.max(Math.ceil(body.length / columns), body.length > 0 ? 1 : 0);
  const cellWidth = Math.max(0, ...sizes.map((size) => size.width));
  const cellHeight = Math.max(0, ...sizes.map((size) => size.height));
  const bodyWidth = columns * cellWidth + Math.max(0, columns - 1) * GROUP_GAP;
  const bodyHeight = rows * cellHeight + Math.max(0, rows - 1) * GROUP_GAP;
  const innerWidth = Math.max(bodyWidth, GROUP_MIN_WIDTH - GROUP_PADDING * 2);
  const band = title ? TITLE_BAND + (body.length > 0 ? GROUP_GAP : 0) : 0;
  const size = { width: innerWidth + GROUP_PADDING * 2, height: GROUP_PADDING * 2 + band + bodyHeight };
  const boxes: Record<string, Box> = {};
  if (title) boxes[title.id] = { x: GROUP_PADDING, y: GROUP_PADDING, width: innerWidth, height: TITLE_BAND };
  if (body.length > 0) {
    const grid: FrameLayout = {
      display: 'grid',
      gap: GROUP_GAP,
      columns: Array.from({ length: columns }, () => cellWidth),
      rows: Array.from({ length: rows }, () => cellHeight),
      justify: 'stretch',
      align: 'stretch',
      children: body.map((child) => ({ id: child.id })),
    };
    const area = { x: GROUP_PADDING + (innerWidth - bodyWidth) / 2, y: GROUP_PADDING + band, width: bodyWidth, height: bodyHeight };
    Object.assign(boxes, measureLayout(grid, area));
  }
  return { size, boxes };
}

/** Natural card sizes and part boxes per variant, in design pixels. */
function cardLayout(variant: CardVariant | undefined, card: Element, children: readonly Element[]): CompositeLayout {
  const content = card.content.kind === 'card' ? card.content : null;
  const present = (id: string | undefined): string | undefined => (id && children.some((child) => child.id === id) ? id : undefined);
  const iconId = present(content?.iconId);
  const titleId = present(content?.titleId);
  const bodyId = present(content?.bodyId);
  const chosen = variant ?? (bodyId ? 'icon-title-body' : iconId ? 'icon-left' : 'title-only');
  const boxes: Record<string, Box> = {};
  const put = (id: string | undefined, box: Box): void => {
    if (id) boxes[id] = box;
  };
  switch (chosen) {
    case 'icon-left':
      put(iconId, { x: 20, y: 20, width: 100, height: 100 });
      put(titleId, { x: iconId ? 144 : 32, y: 38, width: iconId ? 272 : 376, height: 64 });
      return { size: { width: 440, height: 140 }, boxes };
    case 'icon-top':
      put(iconId, { x: 100, y: 28, width: 120, height: 120 });
      put(titleId, { x: 24, y: 176, width: 272, height: 64 });
      put(bodyId, { x: 24, y: 248, width: 272, height: 120 });
      return { size: { width: 320, height: bodyId ? 392 : 268 }, boxes };
    case 'icon-title-body':
      put(iconId, { x: 40, y: 40, width: 110, height: 110 });
      put(titleId, { x: iconId ? 180 : 40, y: 58, width: iconId ? 740 : 880, height: 76 });
      put(bodyId, { x: 40, y: 190, width: 880, height: 230 });
      return { size: { width: 960, height: 460 }, boxes };
    case 'title-only':
      put(titleId, { x: 32, y: 28, width: 376, height: 64 });
      return { size: { width: 440, height: 120 }, boxes };
  }
}

/**
 * Children's boxes as fractions of their composite. Measured at the composite's
 * natural size, so it looks the same in every still and at every size.
 */
export function childLayout(parent: Element, elements: readonly Element[]): Record<string, ElementState> {
  const { size, boxes } = compositeLayout(parent, elements);
  const whole = { x: 0, y: 0, width: size.width, height: size.height };
  const relative: Record<string, ElementState> = {};
  for (const [id, box] of Object.entries(boxes)) relative[id] = toRelative({ ...box, opacity: 1 }, whole);
  return relative;
}

/**
 * A still's states with every child of a placed composite added: verbs place
 * top-level (and detached) elements, and attached children follow their parent.
 * A child state already present wins.
 */
export function withChildren(elements: readonly Element[], states: Record<string, ElementState>): Record<string, ElementState> {
  if (!elements.some((element) => element.parentId != null)) return states;
  const next = { ...states };
  for (const parent of parentOrder(elements)) {
    if (!next[parent.id] || childrenOf(elements, parent.id).length === 0) continue;
    const layout = childLayout(parent, elements);
    for (const [id, box] of Object.entries(layout)) if (!next[id]) next[id] = box;
  }
  return next;
}

/**
 * The states verbs read and write: top-level elements, and children that have
 * left their composite (detached, in world coordinates). Attached children are
 * left out; they follow their parent.
 */
export function verbStates(elements: readonly Element[], states: Record<string, ElementState>): Record<string, ElementState> {
  const nested = new Set(elements.filter((element) => element.parentId != null).map((element) => element.id));
  if (nested.size === 0) return states;
  const next: Record<string, ElementState> = {};
  for (const [id, state] of Object.entries(states)) if (!nested.has(id) || state.detached) next[id] = state;
  return next;
}

/**
 * Verbs write world boxes. A child a verb places has left its composite, so its
 * state is marked detached.
 */
export function detachPlaced(elements: readonly Element[], states: Record<string, ElementState>): Record<string, ElementState> {
  const next = { ...states };
  for (const [id, state] of Object.entries(states)) {
    const element = elements.find((item) => item.id === id);
    if (element?.parentId != null && !state.detached) next[id] = { ...state, detached: true };
  }
  return next;
}

/** A composite's part by role (`icon`, `title`, `body`) or a child id. Undefined when it has none. */
export function partId(elements: readonly Element[], composite: Element, part: string): string | undefined {
  const { content } = composite;
  const roles: Record<string, string | undefined> =
    content.kind === 'card'
      ? { icon: content.iconId, title: content.titleId, body: content.bodyId }
      : content.kind === 'group'
        ? { title: content.titleId }
        : {};
  const named = roles[part];
  if (named) return named;
  return elements.some((element) => element.id === part && element.parentId === composite.id) ? part : undefined;
}

/** An element's display name: its own title, or the text of its title part. */
export function elementTitle(elements: readonly Element[], element: Element): string {
  const own = kindTitle(element.content);
  if (own) return own;
  const titleId = partId(elements, element, 'title');
  const title = titleId ? elements.find((item) => item.id === titleId) : undefined;
  return title ? kindTitle(title.content) : '';
}
