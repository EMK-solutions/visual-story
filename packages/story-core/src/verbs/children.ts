import { canHaveChildren, kindSpec, kindTitle } from '../kinds';
import { measureLayout } from '../layout';
import { childrenOf, parentOrder, toRelative } from '../nesting';
import type { CardVariant, Element, ElementState, FrameLayout, GroupLayout, IconShape, TextAlign, TextStyle } from '../types';
import type { Size } from './arrange';
import { bareListLayout } from './bare-list';
import { CHIP_HEIGHT, CHIP_MARGIN, CHIP_ROOM, NUMBER_CORNER, NUMBER_ROOM, NUMBER_SIZE, flagRoomFor } from './card-marks';
import { CAPTIONED_TEXT, CAPTION_HEIGHT, LABEL_HEIGHT, captionUnderIcon, rowHeight, rowText } from './card-text';
import { lineEms } from './letters';
import { measureStat } from './stat-size';
import { stopLayout } from './stop-card';

/** Room around a group's children and between them, in design pixels at natural size. */
const GROUP_PADDING = 28;
const GROUP_GAP = 20;
/** Height of the band that holds a group's title child. */
const TITLE_BAND = 72;
/** A group is never narrower than this, so its title has room. */
const GROUP_MIN_WIDTH = 360;
/** A group's icon, beside its title. */
const GROUP_ICON = 64;
const GROUP_ICON_GAP = 16;
const LIST_MIN_WIDTH = 520;
const LIST_GAP = 14;
/** Natural widths of a one-row card (`icon-left`, `title-only`) and of an `icon-top` card without a `width` of their own. */
const ONE_ROW_WIDTH = 440;
const ICON_TOP_WIDTH = 320;
const FLAG_SIZE = { width: 140, height: 52 };
/** Room under the words of an `icon-top` card, below its last part. */
const ICON_TOP_MARGIN = 28;
/** Natural sizes of styled text, as a card part or a list row. */
const TEXT_STYLE_SIZES: Record<TextStyle, Size> = {
  title: { width: 560, height: LABEL_HEIGHT },
  caption: { width: 560, height: CAPTION_HEIGHT },
  body: { width: 560, height: 120 },
};
/** A statement's font is this share of its box height (the player's rule). */
export const STATEMENT_FONT = 0.52;
/** The box of a text of two lines is this much higher than that of one line in the same font. */
export const TWO_LINE_BOX = 1.5;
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
  if (content.kind === 'text' && content.style) {
    const { width, height } = TEXT_STYLE_SIZES[content.style];
    return { width, height: height * boxLines(content) };
  }
  if (content.kind === 'text') return content.lines === 2 ? textSize(content.text, kindSpec('text').baseSize.height, 2) : statementSize(content.text);
  if (content.kind === 'stat' && content.sizedBy === 'box') return measureStat(content).size;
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

/** Room to spare beside a line measured letter by letter. */
const LETTER_SLACK = 1.04;
/** `textWidth`, and more for a line of wide letters such as capitals. Only `place` and storyboard specs measure so: the other verbs keep their sizes. */
const lineWidth = (text: string, height: number): number => Math.max(textWidth(text, height), Math.ceil((lineEms(text) * LETTER_SLACK * STATEMENT_FONT + STATEMENT_PADDING) * height));

/** The box of a text whose one line is `height` high: the words on one line, or shared out over two. */
export function textSize(text: string, height: number, lines: 1 | 2 = 1): Size {
  const widthOf = (line: string): number => lineWidth(line, height);
  if (lines === 1) return { width: widthOf(text), height };
  return { width: Math.max(...splitLines(text, widthOf).map(widthOf)), height: height * TWO_LINE_BOX };
}

/** The text on two lines, split where the longer one is shortest, or on one when it is a single word. */
export function splitLines(text: string, widthOf: (line: string) => number): string[] {
  const words = text.split(' ');
  const widest = (lines: readonly string[]): number => Math.max(...lines.map(widthOf));
  return words.slice(1).reduce<string[]>((best, _word, index) => {
    const lines = [words.slice(0, index + 1).join(' '), words.slice(index + 1).join(' ')];
    return best.length === 1 || widest(lines) < widest(best) ? lines : best;
  }, [text]);
}

/** Font size of a text in a box `height` high. */
export const textFont = (height: number, lines?: 2): number => (height * STATEMENT_FONT) / (lines === 2 ? TWO_LINE_BOX : 1);

/** How many times higher than one line's the box of a text is. */
const boxLines = (content: Element['content'] | undefined): number => (content?.kind === 'text' && content.lines === 2 ? TWO_LINE_BOX : 1);

/** A composite's natural size and the boxes of its children inside it. */
export function compositeLayout(parent: Element, elements: readonly Element[], width?: number): CompositeLayout {
  const children = childrenOf(elements, parent.id);
  if (parent.content.kind === 'card') return cardLayout(parent.content.variant, parent, children, width);
  if (parent.content.kind === 'list' && parent.content.surface === 'none') return bareListLayout(children, parent.content.titleId, elements);
  if (parent.content.kind === 'list') return listLayout(children, parent.content.titleId, elements);
  return groupLayout(children, parent.content.kind === 'group' ? parent.content : { kind: 'group' }, elements);
}

type GroupContent = Extract<Element['content'], { kind: 'group' }>;

function groupLayout(children: readonly Element[], group: GroupContent, elements: readonly Element[]): CompositeLayout {
  const layout: GroupLayout = group.layout ?? 'column';
  const title = children.find((child) => child.id === group.titleId);
  const icon = children.find((child) => child.id === group.iconId);
  const body = children.filter((child) => child !== title && child !== icon);
  const sizes = body.map((child) => naturalSize(child, elements));
  const columns = groupColumns(body.length, layout);
  const rows = Math.max(Math.ceil(body.length / columns), body.length > 0 ? 1 : 0);
  const cellWidth = Math.max(0, ...sizes.map((size) => size.width));
  const cellHeight = Math.max(0, ...sizes.map((size) => size.height));
  const bodyWidth = columns * cellWidth + Math.max(0, columns - 1) * GROUP_GAP;
  const bodyHeight = rows * cellHeight + Math.max(0, rows - 1) * GROUP_GAP;
  const innerWidth = Math.max(bodyWidth, (group.width ?? GROUP_MIN_WIDTH) - GROUP_PADDING * 2);
  const titleHeight = TITLE_BAND * boxLines(title?.content);
  const band = title ? titleHeight + (body.length > 0 ? GROUP_GAP : 0) : 0;
  const natural = GROUP_PADDING * 2 + band + bodyHeight;
  const size = { width: innerWidth + GROUP_PADDING * 2, height: body.length === 0 ? Math.max(natural, group.height ?? 0) : natural };
  const boxes: Record<string, Box> = {};
  if (title) Object.assign(boxes, headerBoxes(title, icon, { x: GROUP_PADDING, y: GROUP_PADDING + (size.height - natural) / 2, width: innerWidth, height: titleHeight }));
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
    const cells = measureLayout(grid, area);
    body.forEach((child, index) => {
      const cell = cells[child.id];
      if (cell) boxes[child.id] = cardInCell(child, sizes[index] as Size, cell);
    });
  }
  return { size, boxes };
}

/** A card keeps its shape in a cell higher than it: stretched, its icon would be an oval. */
function cardInCell(child: Element, natural: Size, cell: Box): Box {
  if (child.content.kind !== 'card' || natural.width <= 0) return cell;
  const height = Math.min(cell.height, (cell.width * natural.height) / natural.width);
  return cell.height - height < 1 ? cell : { ...cell, y: cell.y + (cell.height - height) / 2, height };
}

/** A group's title, centred in its band, with the icon right before its words. */
function headerBoxes(title: Element, icon: Element | undefined, band: Box): Record<string, Box> {
  if (!icon) return { [title.id]: band };
  const beside = GROUP_ICON + GROUP_ICON_GAP;
  const words = title.content.kind === 'text' ? textSize(title.content.text, TITLE_BAND, title.content.lines).width : band.width;
  const width = Math.min(words, band.width - beside);
  const x = band.x + (band.width - beside - width) / 2;
  return { [icon.id]: { x, y: band.y + (band.height - GROUP_ICON) / 2, width: GROUP_ICON, height: GROUP_ICON }, [title.id]: { ...band, x: x + beside, width } };
}

/** Natural width a group needs for its title on one line or two, with its icon. */
export function groupWidthFor(title: string, lines: 1 | 2, hasIcon: boolean): number {
  return textSize(title, TITLE_BAND, lines).width + (hasIcon ? GROUP_ICON + GROUP_ICON_GAP : 0) + GROUP_PADDING * 2;
}

/** The natural box of one child of a group that is `size` large and lays `count` of them out in `layout`. */
export function groupCell(size: Size, count: number, layout: GroupLayout, titleLines: 1 | 2): Size {
  const columns = groupColumns(count, layout);
  const rows = Math.max(1, Math.ceil(count / columns));
  const band = TITLE_BAND * (titleLines === 2 ? TWO_LINE_BOX : 1) + GROUP_GAP;
  return {
    width: (size.width - GROUP_PADDING * 2 - GROUP_GAP * (columns - 1)) / columns,
    height: (size.height - GROUP_PADDING * 2 - band - GROUP_GAP * (rows - 1)) / rows,
  };
}

const groupColumns = (count: number, layout: GroupLayout): number =>
  layout === 'column' ? 1 : layout === 'row' ? Math.max(count, 1) : Math.max(Math.ceil(Math.sqrt(count)), 1);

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
 * own `width` replaces the default of a one-row or `icon-top` card, its `height` that
 * of a one-row card. An `icon-top` card is at least its `height`, with its parts at the top.
 * A caption stands under the title (`card-text.ts`), and the default height has room for it.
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
  const captionId = present(content?.captionId);
  const numberId = present(content?.numberId);
  /** The badge of a number stands left of the icon of a one-row card, and widens it. */
  const numberRoom = numberId ? NUMBER_ROOM : 0;
  const putNumber = (box: Box): void => {
    if (numberId) boxes[numberId] = box;
  };
  /** A flag with a `flagWidth` is a status chip: it sizes by its box, and stands under the label of an `icon-top` card. */
  const isChip = flagId !== undefined && content?.flagWidth !== undefined;
  const flag = { width: content?.flagWidth ?? FLAG_SIZE.width, height: isChip ? CHIP_HEIGHT : FLAG_SIZE.height };
  /** A flag sits at the right end of a one-row card and widens it. */
  const flagRoom = flagId ? flagRoomFor(flag.width) : 0;
  const chosen = variant ?? (bodyId ? 'icon-title-body' : iconId ? 'icon-left' : 'title-only');
  const boxes: Record<string, Box> = {};
  const put = (id: string | undefined, box: Box): void => {
    if (id) boxes[id] = box;
  };
  const titleHeight = LABEL_HEIGHT * boxLines(children.find((child) => child.id === titleId)?.content);
  /** Title and caption of a one-row card, between two edges. */
  const putText = (height: number, x: number, across: number): void => {
    const text = rowText(height, titleHeight, captionId !== undefined);
    put(titleId, { x, width: across, ...text.title });
    put(captionId, { x, width: across, ...text.caption });
  };
  switch (chosen) {
    case 'icon-left': {
      const whole = Math.max((content?.width ?? ONE_ROW_WIDTH) + flagRoom + numberRoom, width ?? 0);
      const titleX = (iconId ? 144 : 32) + numberRoom;
      const height = content?.height ?? rowHeight(true, titleHeight, captionId !== undefined);
      putNumber({ x: NUMBER_CORNER, y: (height - NUMBER_SIZE) / 2, width: NUMBER_SIZE, height: NUMBER_SIZE });
      put(iconId, { x: 20 + numberRoom, y: (height - 100) / 2, width: 100, height: 100 });
      putText(height, titleX, whole - titleX - 24 - flagRoom);
      put(flagId, { x: whole - CHIP_MARGIN - flag.width, y: height / 2 - flag.height / 2, ...flag });
      return { size: { width: whole, height }, boxes };
    }
    case 'icon-top': {
      const whole = content?.width ?? ICON_TOP_WIDTH;
      put(iconId, { x: (whole - 120) / 2, y: 28, width: 120, height: 120 });
      putNumber({ x: NUMBER_CORNER, y: NUMBER_CORNER, width: NUMBER_SIZE, height: NUMBER_SIZE });
      const added = titleHeight - LABEL_HEIGHT;
      const below = captionUnderIcon(captionId !== undefined, added);
      // A label that may take two lines but has one here: the card is as high as for one.
      const wanted = content?.height === undefined ? undefined : content.height - (isChip ? CHIP_ROOM : 0);
      const spare = bodyId || wanted === undefined ? 0 : Math.min(added, Math.max(0, below.height + below.added - wanted));
      put(titleId, { x: 24, y: 176 - spare / 2, width: whole - 48, height: titleHeight });
      put(captionId, { x: 24, y: below.y + added - spare, width: whole - 48, height: CAPTION_HEIGHT });
      put(bodyId, { x: 24, y: 248 + added, width: whole - 48, height: 120 });
      const own = (bodyId ? 392 + added : below.height + (spare > 0 ? added - spare : below.added)) + (isChip ? CHIP_ROOM : 0);
      const height = Math.max(own, content?.height ?? 0);
      // A chip stands in the middle under the words; a tag in the old way overhangs the top right corner.
      put(flagId, isChip ? { x: (whole - flag.width) / 2, y: height - ICON_TOP_MARGIN - flag.height, ...flag } : { x: whole + 16 - flag.width, y: 20, ...FLAG_SIZE });
      return { size: { width: whole, height }, boxes };
    }
    case 'icon-title-body':
      put(iconId, { x: 40, y: 40, width: 110, height: 110 });
      put(titleId, { x: iconId ? 180 : 40, y: 58, width: iconId ? 740 : 880, height: 76 });
      put(bodyId, { x: 40, y: 190, width: 880, height: 230 });
      put(flagId, { x: 960 - 40 - FLAG_SIZE.width, y: 40, ...FLAG_SIZE });
      return { size: { width: 960, height: 460 }, boxes };
    case 'title-only': {
      const whole = Math.max((content?.width ?? ONE_ROW_WIDTH) + flagRoom + numberRoom, width ?? 0);
      const height = content?.height ?? rowHeight(false, titleHeight, captionId !== undefined);
      putNumber({ x: NUMBER_CORNER, y: (height - NUMBER_SIZE) / 2, width: NUMBER_SIZE, height: NUMBER_SIZE });
      putText(height, 32 + numberRoom, whole - 56 - flagRoom - numberRoom);
      put(flagId, { x: whole - CHIP_MARGIN - flag.width, y: height / 2 - flag.height / 2, ...flag });
      return { size: { width: whole, height }, boxes };
    }
    case 'stop':
      return stopLayout(card, children, width);
    case 'text':
      return textCardLayout(card, children);
  }
}

/**
 * Words without a card that have a caption, or stand beside some that do (then the
 * content says a `height`): the label as large as on a card, the caption under it.
 * Until then the card is as large as its label, which is drawn as a loose text.
 */
function textCardLayout(card: Element, children: readonly Element[]): CompositeLayout {
  const content = card.content.kind === 'card' ? card.content : undefined;
  const title = children.find(({ id }) => id === content?.titleId);
  const caption = children.find(({ id }) => id === content?.captionId);
  const flag = children.find(({ id }) => id === content?.flagId);
  const badge = children.find(({ id }) => id === content?.numberId);
  if (title?.content.kind !== 'text') throw new Error(`"${card.id}": a card of the variant "text" needs a title`);
  const { text, style, lines } = title.content;
  if (!caption && !flag && !badge && content?.height === undefined) {
    const size = textSize(text, style === 'title' ? LABEL_HEIGHT : kindSpec('text').baseSize.height, lines);
    return { size, boxes: { [title.id]: { x: 0, y: 0, ...size } } };
  }
  const label = textSize(text, LABEL_HEIGHT, lines);
  const below = caption?.content.kind === 'text' ? textSize(caption.content.text, CAPTION_HEIGHT).width : 0;
  // Its `width` is the whole of it, with the room of a chip at the right end.
  const flagWidth = flag ? (content?.flagWidth ?? FLAG_SIZE.width) : 0;
  const room = flag ? flagRoomFor(flagWidth) : 0;
  const lead = badge ? NUMBER_ROOM : 0;
  const width = Math.max((content?.width ?? 0) - room - lead, label.width, below);
  const height = content?.height ?? (lines === 2 ? CAPTIONED_TEXT.two : CAPTIONED_TEXT.one);
  const at = rowText(height, label.height, true);
  const isCentred = content?.align === 'center';
  // The words of an unstyled label stand in the middle of its box, so on the left they start after its padding.
  const indent = style === 'title' ? 0 : (STATEMENT_PADDING / 2) * LABEL_HEIGHT;
  const whole = (isCentred ? width : width + indent) + room + lead;
  const boxes: Record<string, Box> = { [title.id]: { x: lead + (isCentred ? (width - label.width) / 2 : 0), width: label.width, ...at.title } };
  if (caption) boxes[caption.id] = { x: lead + (isCentred ? (width - below) / 2 : indent), width: below, ...at.caption };
  if (badge) boxes[badge.id] = { x: 0, y: (height - NUMBER_SIZE) / 2, width: NUMBER_SIZE, height: NUMBER_SIZE };
  if (flag) boxes[flag.id] = { x: whole - flagWidth, y: (height - CHIP_HEIGHT) / 2, width: flagWidth, height: CHIP_HEIGHT };
  return { size: { width: whole, height }, boxes };
}

/**
 * Children's boxes as fractions of their composite. Measured at the composite's
 * natural size, so it looks the same in every still and at every size. `gone`: what
 * its own parent is laid out without, which decides the width it gets there.
 */
export function childLayout(parent: Element, elements: readonly Element[], held?: ReadonlySet<string>, gone: ReadonlySet<string> = NONE_HELD): Record<string, ElementState> {
  const laid = held ? withoutHeld(parent, elements, held) : elements;
  const { size, boxes } = compositeLayout(parent, laid, assignedWidth(parent, gone.size > 0 ? elements.filter(({ id }) => !gone.has(id)) : elements));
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
  gone: ReadonlySet<string> = NONE_HELD,
): Record<string, ElementState> {
  if (!elements.some((element) => element.parentId != null)) return states;
  const next = { ...states };
  for (const parent of parentOrder(elements)) {
    if (!next[parent.id] || childrenOf(elements, parent.id).length === 0) continue;
    const room = rooms[parent.id];
    const layout = childLayout(parent, elements, room === 'shown' ? held : gone, gone);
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

/** The elements a box is laid out with: without its held children when its room is `shown`, and never with those that left it. */
export function roomElements(draft: { elements: readonly Element[]; held: ReadonlySet<string>; gone: ReadonlySet<string>; rooms: Readonly<Record<string, BoxRoom>> }, parent: Element): readonly Element[] {
  return withoutHeld(parent, draft.elements, draft.rooms[parent.id] === 'shown' ? draft.held : draft.gone);
}

/** Elements without the held children of `parent`, so its layout covers only those shown. */
export function withoutHeld(parent: Element, elements: readonly Element[], held: ReadonlySet<string>): readonly Element[] {
  if (held.size === 0) return elements;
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

/** A composite's part by role (`icon`, `title`, `body`, `caption`, …) or a child id. Undefined when it has none. */
export function partId(elements: readonly Element[], composite: Element, part: string): string | undefined {
  const { content } = composite;
  const roles: Record<string, string | undefined> =
    content.kind === 'card'
      ? { icon: content.iconId, title: content.titleId, body: content.bodyId, flag: content.flagId, caption: content.captionId, number: content.numberId, dot: content.dotId }
      : content.kind === 'group'
        ? { title: content.titleId, icon: content.iconId }
        : content.kind === 'list'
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
