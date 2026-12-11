import { canHaveChildren, kindSpec, kindTitle } from '../kinds';
import { measureLayout } from '../layout';
import { childrenOf, parentOrder, toRelative } from '../nesting';
import type { CardVariant, Element, ElementState, FrameLayout, GroupLayout, IconShape, TextAlign } from '../types';
import type { Size } from './arrange';

/** Room around a group's children and between them, in design pixels at natural size. */
const GROUP_PADDING = 28;
const GROUP_GAP = 20;
/** Height of the band that holds a group's title child. */
const TITLE_BAND = 72;
/** A group is never narrower than this, so its title has room. */
const GROUP_MIN_WIDTH = 360;
const LIST_MIN_WIDTH = 520;
const LIST_GAP = 14;
/** Natural widths of a one-row card (`icon-left`, `title-only`) and of an `icon-top` card without a `width` of their own. */
const ONE_ROW_WIDTH = 440;
const ICON_TOP_WIDTH = 320;
const FLAG_SIZE = { width: 140, height: 52 };
/** Natural sizes of styled text, as a card part or a list row. */
const TEXT_STYLE_SIZES: Record<'title' | 'body', Size> = {
  title: { width: 560, height: 64 },
  body: { width: 560, height: 120 },
};
/** A statement's font is this share of its box height (the player's rule). */
export const STATEMENT_FONT = 0.52;
/** Average glyph width of a statement, in ems, with room to spare. */
const STATEMENT_GLYPH = 0.56;
/** Side padding of a statement, as a share of its height. */
const STATEMENT_PADDING = 0.4;
const NONE_HELD: ReadonlySet<string> = new Set();
/** How far below its place a held child waits, as a share of its own height. */
const HELD_DROP = 0.35;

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
  const { content } = element;
  if (content.kind === 'text' && content.style) return TEXT_STYLE_SIZES[content.style];
  if (content.kind === 'text') return statementSize(content.text);
  const children = childrenOf(elements, element.id);
  if (!canHaveChildren(element.content) || children.length === 0) return kindSpec(element.content.kind).baseSize;
  return compositeLayout(element, elements).size;
}

/**
 * A statement (unstyled text) reads on one line: its font follows the box height,
 * so the box is at least as wide as the words. Never narrower than the kind's base.
 */
export function statementSize(text: string): Size {
  const base = kindSpec('text').baseSize;
  return { width: Math.max(base.width, textWidth(text, base.height)), height: base.height };
}

/** Estimated width of one line of text whose font follows its box `height`, with side padding. */
export function textWidth(text: string, height: number): number {
  return Math.ceil(text.length * STATEMENT_FONT * STATEMENT_GLYPH * height + STATEMENT_PADDING * height);
}

/** A composite's natural size and the boxes of its children inside it. */
export function compositeLayout(parent: Element, elements: readonly Element[], width?: number): CompositeLayout {
  const children = childrenOf(elements, parent.id);
  if (parent.content.kind === 'card') return cardLayout(parent.content.variant, parent, children, width);
  if (parent.content.kind === 'list') return listLayout(children, parent.content.titleId, elements);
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
  const columns = layout === 'column' ? 1 : layout === 'row' ? Math.max(body.length, 1) : Math.max(Math.ceil(Math.sqrt(body.length)), 1);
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

/** A list: the title band, then each row at its natural height, all as wide as the widest. */
function listLayout(children: readonly Element[], titleId: string | undefined, elements: readonly Element[]): CompositeLayout {
  const title = children.find((child) => child.id === titleId);
  const rows = children.filter((child) => child !== title);
  const sizes = rows.map((row) => naturalSize(row, elements));
  const innerWidth = Math.max(LIST_MIN_WIDTH - GROUP_PADDING * 2, ...sizes.map((size) => size.width));
  const boxes: Record<string, Box> = {};
  let y = GROUP_PADDING;
  if (title) {
    boxes[title.id] = { x: GROUP_PADDING, y, width: innerWidth, height: TITLE_BAND };
    y += TITLE_BAND + LIST_GAP;
  }
  rows.forEach((row, index) => {
    const height = sizes[index]?.height ?? 0;
    boxes[row.id] = { x: GROUP_PADDING, y, width: innerWidth, height };
    y += height + LIST_GAP;
  });
  const height = (rows.length > 0 || title ? y - LIST_GAP : y) + GROUP_PADDING;
  return { size: { width: innerWidth + GROUP_PADDING * 2, height }, boxes };
}

/**
 * Natural card sizes and part boxes per variant, in design pixels. The content's
 * own `width` replaces the default of a one-row or `icon-top` card.
 *
 * A one-row card (`icon-left`, `title-only`) given more `width` than it needs (a
 * row of a list as wide as its widest row) keeps its icon round: the title takes
 * the extra width and the flag stays at the right end.
 */
function cardLayout(variant: CardVariant | undefined, card: Element, children: readonly Element[], width?: number): CompositeLayout {
  const content = card.content.kind === 'card' ? card.content : null;
  const present = (id: string | undefined): string | undefined => (id && children.some((child) => child.id === id) ? id : undefined);
  const iconId = present(content?.iconId);
  const titleId = present(content?.titleId);
  const bodyId = present(content?.bodyId);
  const flagId = present(content?.flagId);
  /** A flag sits at the right end of a one-row card and widens it. */
  const flagRoom = flagId ? FLAG_SIZE.width + 20 : 0;
  const chosen = variant ?? (bodyId ? 'icon-title-body' : iconId ? 'icon-left' : 'title-only');
  const boxes: Record<string, Box> = {};
  const put = (id: string | undefined, box: Box): void => {
    if (id) boxes[id] = box;
  };
  switch (chosen) {
    case 'icon-left': {
      const whole = Math.max((content?.width ?? ONE_ROW_WIDTH) + flagRoom, width ?? 0);
      const titleX = iconId ? 144 : 32;
      put(iconId, { x: 20, y: 20, width: 100, height: 100 });
      put(titleId, { x: titleX, y: 38, width: whole - titleX - 24 - flagRoom, height: 64 });
      put(flagId, { x: whole - 20 - FLAG_SIZE.width, y: 70 - FLAG_SIZE.height / 2, ...FLAG_SIZE });
      return { size: { width: whole, height: 140 }, boxes };
    }
    case 'icon-top': {
      const whole = content?.width ?? ICON_TOP_WIDTH;
      put(iconId, { x: (whole - 120) / 2, y: 28, width: 120, height: 120 });
      put(titleId, { x: 24, y: 176, width: whole - 48, height: 64 });
      put(bodyId, { x: 24, y: 248, width: whole - 48, height: 120 });
      put(flagId, { x: whole + 16 - FLAG_SIZE.width, y: 20, ...FLAG_SIZE });
      return { size: { width: whole, height: bodyId ? 392 : 268 }, boxes };
    }
    case 'icon-title-body':
      put(iconId, { x: 40, y: 40, width: 110, height: 110 });
      put(titleId, { x: iconId ? 180 : 40, y: 58, width: iconId ? 740 : 880, height: 76 });
      put(bodyId, { x: 40, y: 190, width: 880, height: 230 });
      put(flagId, { x: 960 - 40 - FLAG_SIZE.width, y: 40, ...FLAG_SIZE });
      return { size: { width: 960, height: 460 }, boxes };
    case 'title-only': {
      const whole = Math.max((content?.width ?? ONE_ROW_WIDTH) + flagRoom, width ?? 0);
      put(titleId, { x: 32, y: 28, width: whole - 56 - flagRoom, height: 64 });
      put(flagId, { x: whole - 20 - FLAG_SIZE.width, y: 60 - FLAG_SIZE.height / 2, ...FLAG_SIZE });
      return { size: { width: whole, height: 120 }, boxes };
    }
  }
}

/**
 * Children's boxes as fractions of their composite. Measured at the composite's
 * natural size, so it looks the same in every still and at every size.
 */
export function childLayout(parent: Element, elements: readonly Element[], held?: ReadonlySet<string>): Record<string, ElementState> {
  const laid = held ? withoutHeld(parent, elements, held) : elements;
  const { size, boxes } = compositeLayout(parent, laid, assignedWidth(parent, elements));
  const whole = { x: 0, y: 0, width: size.width, height: size.height };
  const relative: Record<string, ElementState> = {};
  for (const [id, box] of Object.entries(boxes)) relative[id] = toRelative({ ...box, opacity: 1 }, whole);
  return relative;
}

/**
 * The width a nested composite is drawn at, scaled to its natural height: the
 * box its own parent gives it (a list stretches its rows to one width).
 */
function assignedWidth(element: Element, elements: readonly Element[]): number | undefined {
  const parent = element.parentId ? elements.find((item) => item.id === element.parentId) : undefined;
  if (!parent) return undefined;
  const box = compositeLayout(parent, elements).boxes[element.id];
  if (!box || box.height <= 0) return undefined;
  return (box.width * naturalSize(element, elements).height) / box.height;
}

/**
 * A still's states with every child of a placed composite added: verbs place
 * top-level (and detached) elements, and attached children follow their parent.
 * A child state already present wins.
 */
export function withChildren(
  elements: readonly Element[],
  states: Record<string, ElementState>,
  held: ReadonlySet<string> = NONE_HELD,
  rooms: Readonly<Record<string, BoxRoom>> = {},
): Record<string, ElementState> {
  if (!elements.some((element) => element.parentId != null)) return states;
  const next = { ...states };
  for (const parent of parentOrder(elements)) {
    if (!next[parent.id] || childrenOf(elements, parent.id).length === 0) continue;
    const room = rooms[parent.id];
    const layout = childLayout(parent, elements, room === 'shown' ? held : undefined);
    for (const [id, box] of Object.entries(layout)) {
      const own = next[id];
      // A box's children follow its room in every new still, unless a verb took one out of it.
      if (own && !(room && !own.detached)) continue;
      // A held row waits a little below its place, so revealing it rises in.
      next[id] = held.has(id) ? { ...box, y: box.y + box.height * HELD_DROP, opacity: 0 } : box;
    }
  }
  return next;
}

/**
 * How much room a box (a group placed by `boxes`) takes. `shown`: its title and
 * the children shown so far, so it grows as they arrive (with none, it reads as
 * a text box). `all`: every child's place is kept, shown or not (a container).
 */
export type BoxRoom = 'shown' | 'all';

/** The elements a box is laid out with: without its held children when its room is `shown`. */
export function roomElements(draft: { elements: readonly Element[]; held: ReadonlySet<string>; rooms: Readonly<Record<string, BoxRoom>> }, parent: Element): readonly Element[] {
  return draft.rooms[parent.id] === 'shown' ? withoutHeld(parent, draft.elements, draft.held) : draft.elements;
}

/** Elements without the held children of `parent`, so its layout covers only those shown. */
export function withoutHeld(parent: Element, elements: readonly Element[], held: ReadonlySet<string>): readonly Element[] {
  return elements.filter((element) => element.parentId !== parent.id || !held.has(element.id));
}

/**
 * Every `stat` in the still carries the number it shows: the last value a `count`
 * set (`values`), else its content's value. Then a move between two stills tweens
 * the number, and a stat that is not counted keeps its number.
 */
export function withValues(
  elements: readonly Element[],
  states: Record<string, ElementState>,
  values: Readonly<Record<string, number>>,
): Record<string, ElementState> {
  let next: Record<string, ElementState> | null = null;
  for (const element of elements) {
    if (element.content.kind !== 'stat') continue;
    const state = states[element.id];
    if (!state) continue;
    const value = values[element.id] ?? element.content.value;
    if (state.value === value) continue;
    next ??= { ...states };
    next[element.id] = { ...state, value };
  }
  return next ?? states;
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
      ? { icon: content.iconId, title: content.titleId, body: content.bodyId, flag: content.flagId }
      : content.kind === 'group' || content.kind === 'list'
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

/**
 * How messages name an element: its title, else (a card's icon, say) the name of
 * what it is part of, else its id. An icon's own title is its reference, not a name.
 */
export function displayName(elements: readonly Element[], id: string): string {
  const element = elements.find((item) => item.id === id);
  if (!element) return id;
  const title = elementTitle(elements, element);
  if (title && !title.includes(':')) return title;
  return element.parentId != null ? displayName(elements, element.parentId) : id;
}

function cardOf(elements: readonly Element[], element: Element): Element | undefined {
  const parent = element.parentId ? elements.find((item) => item.id === element.parentId) : undefined;
  return parent?.content.kind === 'card' ? parent : undefined;
}

/**
 * How a `title` or `body` text lines up: its own `align`, else its card's, else
 * `center` under an `icon-top` card's icon and `left` everywhere else.
 */
export function textAlignOf(elements: readonly Element[], element: Element): TextAlign {
  if (element.content.kind === 'text' && element.content.align) return element.content.align;
  const card = cardOf(elements, element);
  if (card?.content.kind !== 'card') return 'left';
  return card.content.align ?? (card.content.variant === 'icon-top' ? 'center' : 'left');
}

/** An icon's backdrop: its own `shape`, else its card's `iconShape`, else `circle`. */
export function iconShapeOf(elements: readonly Element[], element: Element): IconShape {
  if (element.content.kind === 'icon' && element.content.shape) return element.content.shape;
  const card = cardOf(elements, element);
  return (card?.content.kind === 'card' ? card.content.iconShape : undefined) ?? 'circle';
}
