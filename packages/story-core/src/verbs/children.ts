import { canHaveChildren, kindSpec } from '../kinds';
import { measureLayout } from '../layout';
import { childrenOf, parentOrder, toRelative } from '../nesting';
import type { CardVariant, Element, ElementState, FrameLayout, GroupLayout, LineHeightKeyword, TextStyle } from '../types';
import type { Size } from './arrange';
import { bareListLayout } from './bare-list';
import { CHIP_HEIGHT, CHIP_MARGIN, NUMBER_BEFORE_ICON, NUMBER_CORNER, NUMBER_OVER_ICON, NUMBER_ROOM, NUMBER_SIZE, TOP_CHIP, TOP_CHIP_ROOM, UNDER_CHIP_GAP, UNDER_CHIP_ROOM, flagRoomFor } from './card-marks';
import { CAPTIONED_TEXT, CAPTION_HEIGHT, LABEL_HEIGHT, LABEL_LINE, captionUnderIcon, rowHeight, rowText } from './card-text';
import { splitLines } from './letters';
import { legendSize, mapLayout, mapSize, regionBox, regionLayout } from './map-layout';
import { measureStat } from './stat-size';
import { stopLayout } from './stop-card';
import { cardBodyHeight, iconTitleBodyLayout, partWords, widened } from './card-widths';
import { TWO_LINE_BOX, textKindOf, twoLineBox, type LookWeight } from '../text-styles';
import { ESTIMATE_MEASURING, STATEMENT_PADDING, letterWidth, measuredSize, measuredWidth, textWidth, type Measuring } from '../measure';
import { BODY_WIDTH, bodyHeight, hasContentHeights } from '../text-lines';

export { displayName, elementTitle, iconShapeOf, partId, textAlignOf } from './element-parts';
export { splitLines } from './letters';
export { STATEMENT_FONT, TWO_LINE_BOX, textFont } from '../text-styles';
export { textWidth } from '../measure';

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
/** Room right of the words of a one-row card. */
const CARD_END = 24;
const FLAG_SIZE = { width: 140, height: 52 };
/** Room under the words of an `icon-top` card, below its last part. */
const ICON_TOP_MARGIN = 28;
/** Natural sizes of styled text, as a card part or a list row: a `body`'s whatever its words (until P6), the least of a `title` and a `caption`. */
const TEXT_STYLE_SIZES: Record<TextStyle, Size> = {
  title: { width: 560, height: LABEL_HEIGHT },
  caption: { width: 560, height: CAPTION_HEIGHT },
  body: { width: 560, height: 120 },
};
const NONE_HELD: ReadonlySet<string> = new Set();
/** How far below its place a held child waits, as a share of its own height. */
export const HELD_DROP = 0.35;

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
export function naturalSize(element: Element, elements: readonly Element[], measuring: Measuring = ESTIMATE_MEASURING): Size {
  const { content } = element;
  if (content.kind === 'text') return textNaturalSize(content, element.look?.weight, measuring);
  if (content.kind === 'stat' && content.sizedBy === 'box') return measureStat(content, measuring).size;
  if (content.kind === 'map') return mapSize(content);
  if (content.kind === 'legend') return legendSize(element, elements);
  if (content.kind === 'map-region') {
    const { width, height } = regionBox(content);
    return { width, height };
  }
  const children = childrenOf(elements, element.id);
  if (!canHaveChildren(element.content) || children.length === 0) return kindSpec(element.content.kind).baseSize;
  return compositeLayout(element, elements, undefined, measuring).size;
}

type TextContent = Extract<Element['content'], { kind: 'text' }>;

/**
 * A text's natural size. A `body`: 560 wide; its wrapped height with a real measurer, 120 with the estimate. A `title` or a `caption` is at least as wide as its
 * measured words and never narrower than its fixed width (the estimate gives that width: rule `{ fixed }`). A style the
 * engine does not know (from untyped input) is sized as a statement; validation reports it.
 */
function textNaturalSize(content: TextContent, look: LookWeight | undefined, measuring: Measuring): Size {
  const kind = textKindOf(content);
  const lines = content.lines === 2 ? 2 : 1;
  if (kind === 'statement') return measuredStatement(content.text, lines, look, measuring, content.lineHeight);
  const base = TEXT_STYLE_SIZES[kind];
  const height = base.height * boxLines(content);
  if (kind === 'body') return hasContentHeights(measuring) ? { width: BODY_WIDTH, height: bodyHeight(measuring, content.text, BODY_WIDTH, content.lineHeight) } : { width: base.width, height };
  const words = measuredSize(measuring, content.text, kind, base.height, lines, look, { fixed: base.width }, content.lineHeight);
  return { width: Math.max(base.width, words.width), height };
}

/** A statement's natural size by the measurer: split over two lines, or `statementSize` on one. */
function measuredStatement(text: string, lines: 1 | 2, look: LookWeight | undefined, measuring: Measuring, lineHeight?: LineHeightKeyword): Size {
  const base = kindSpec('text').baseSize;
  if (lines === 2) return measuredSize(measuring, text, 'statement', base.height, 2, look, undefined, lineHeight);
  return { width: Math.max(base.width, measuredWidth(measuring, text, 'statement', base.height, look)), height: base.height };
}

/**
 * A statement (unstyled text) reads on one line: its font follows the box height,
 * so the box is at least as wide as the words. Never narrower than the kind's base.
 */
export function statementSize(text: string): Size {
  const base = kindSpec('text').baseSize;
  return { width: Math.max(base.width, textWidth(text, base.height)), height: base.height };
}

/** The box of a text whose one line is `height` high: the words on one line, or shared out over two. `split`: how they are shared out. */
export function textSize(text: string, height: number, lines: 1 | 2 = 1, split: typeof splitLines = splitLines): Size {
  const widthOf = (line: string): number => letterWidth(line, height);
  if (lines === 1) return { width: widthOf(text), height };
  return { width: Math.max(...split(text, widthOf).map(widthOf)), height: height * TWO_LINE_BOX };
}

/** The same with no line height: the icon-top card keeps the legacy two-line box (P2 Risks). */
const legacyLines = (content: Element['content'] | undefined): number => (content?.kind === 'text' && content.lines === 2 ? TWO_LINE_BOX : 1);
/** How many times higher than one line's the box of a text is. */
const boxLines = (content: Element['content'] | undefined): number => (content?.kind === 'text' && content.lines === 2 ? twoLineBox(content.lineHeight) : 1);

/** A composite's natural size and the boxes of its children inside it. */
export function compositeLayout(parent: Element, elements: readonly Element[], width?: number, measuring: Measuring = ESTIMATE_MEASURING): CompositeLayout {
  if (parent.content.kind === 'map') return mapLayout(parent, elements);
  if (parent.content.kind === 'map-region') return regionLayout(parent, elements);
  const children = childrenOf(elements, parent.id);
  if (parent.content.kind === 'card') return cardLayout(parent.content.variant, parent, children, width, measuring);
  if (parent.content.kind === 'list' && parent.content.surface === 'none') return bareListLayout(children, parent.content.titleId, elements, measuring);
  if (parent.content.kind === 'list') return listLayout(children, parent.content.titleId, elements, measuring);
  return groupLayout(children, parent.content.kind === 'group' ? parent.content : { kind: 'group' }, elements, measuring);
}

/** The box of a text child whose one line is `height` high, by the measurer (`textSize` under the estimate). */
function childTextSize(child: Element, content: TextContent, height: number, lines: 1 | 2 | undefined, measuring: Measuring): Size {
  return measuredSize(measuring, content.text, textKindOf(content), height, lines, child.look?.weight, undefined, content.lineHeight);
}

type GroupContent = Extract<Element['content'], { kind: 'group' }>;

function groupLayout(children: readonly Element[], group: GroupContent, elements: readonly Element[], measuring: Measuring): CompositeLayout {
  const layout: GroupLayout = group.layout ?? 'column';
  const title = children.find((child) => child.id === group.titleId);
  const icon = children.find((child) => child.id === group.iconId);
  const body = children.filter((child) => child !== title && child !== icon);
  const sizes = body.map((child) => naturalSize(child, elements, measuring));
  const columns = groupColumns(body.length, layout);
  const rows = Math.max(Math.ceil(body.length / columns), body.length > 0 ? 1 : 0);
  const cellWidth = Math.max(0, ...sizes.map((size) => size.width));
  const cellHeight = Math.max(0, ...sizes.map((size) => size.height));
  const bodyWidth = columns * cellWidth + Math.max(0, columns - 1) * GROUP_GAP;
  const bodyHeight = rows * cellHeight + Math.max(0, rows - 1) * GROUP_GAP;
  // The title band is as wide as the measured title beside its icon (TM P6.6; 0 under the estimate).
  const titleWords = partWords(title, TITLE_BAND, measuring);
  const beside = icon ? GROUP_ICON + GROUP_ICON_GAP : 0;
  const innerWidth = Math.max(bodyWidth, (group.width ?? GROUP_MIN_WIDTH) - GROUP_PADDING * 2, titleWords > 0 ? titleWords + beside : 0);
  const titleHeight = TITLE_BAND * boxLines(title?.content);
  const band = title ? titleHeight + (body.length > 0 ? GROUP_GAP : 0) : 0;
  const natural = GROUP_PADDING * 2 + band + bodyHeight;
  const size = { width: innerWidth + GROUP_PADDING * 2, height: body.length === 0 ? Math.max(natural, group.height ?? 0) : natural };
  const boxes: Record<string, Box> = {};
  if (title) Object.assign(boxes, headerBoxes(title, icon, { x: GROUP_PADDING, y: GROUP_PADDING + (size.height - natural) / 2, width: innerWidth, height: titleHeight }, measuring));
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
function headerBoxes(title: Element, icon: Element | undefined, band: Box, measuring: Measuring): Record<string, Box> {
  if (!icon) return { [title.id]: band };
  const beside = GROUP_ICON + GROUP_ICON_GAP;
  const words = title.content.kind === 'text' ? childTextSize(title, title.content, TITLE_BAND, title.content.lines, measuring).width : band.width;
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
function listLayout(children: readonly Element[], titleId: string | undefined, elements: readonly Element[], measuring: Measuring): CompositeLayout {
  const title = children.find((child) => child.id === titleId);
  const rows = children.filter((child) => child !== title);
  const sizes = rows.map((row) => naturalSize(row, elements, measuring));
  const innerWidth = Math.max(LIST_MIN_WIDTH - GROUP_PADDING * 2, ...sizes.map((size) => size.width), partWords(title, TITLE_BAND, measuring));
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
function cardLayout(variant: CardVariant | undefined, card: Element, children: readonly Element[], width: number | undefined, measuring: Measuring): CompositeLayout {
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
  const isUnder = isChip && content?.isFlagUnder === true;
  const flagRoom = flagId && !isUnder ? flagRoomFor(flag.width) : 0;
  const underRoom = isUnder ? UNDER_CHIP_ROOM : 0;
  const chosen = variant ?? (bodyId ? 'icon-title-body' : iconId ? 'icon-left' : 'title-only');
  const boxes: Record<string, Box> = {};
  const put = (id: string | undefined, box: Box): void => {
    if (id) boxes[id] = box;
  };
  const titleHeight = LABEL_HEIGHT * boxLines(children.find((child) => child.id === titleId)?.content);
  const captionBox = captionId ? CAPTION_HEIGHT * boxLines(children.find((child) => child.id === captionId)?.content) : 0;
  /** What the caption takes here, and the box its type follows: that one is for two lines also where it has one. */
  const captionHeight = content?.isCaptionOneLine ? Math.min(CAPTION_HEIGHT, captionBox) : captionBox;
  /** The measured words of the title and the caption (TM P6.6): 0 under the estimate, so the widths below stay today's. */
  const words = Math.max(partWords(children.find((child) => child.id === titleId), LABEL_HEIGHT, measuring), partWords(children.find((child) => child.id === captionId), CAPTION_HEIGHT, measuring));
  const putCaption = (x: number, across: number, y: number): void => put(captionId, { x, width: across, y: y - (captionBox - captionHeight) / 2, height: captionBox });
  /** Title and caption of a one-row card, between two edges, and its flag: at the right end, or under them. */
  const putText = (height: number, x: number, across: number): void => {
    const text = rowText(height - underRoom, titleHeight, captionHeight);
    put(titleId, { x, width: across, ...text.title });
    putCaption(x, across, text.caption.y);
    const below = captionId ? text.caption.y + captionHeight : text.title.y + text.title.height;
    const start = content?.align === 'center' ? x + (across - flag.width) / 2 : x;
    put(flagId, isUnder ? { x: start, y: below + UNDER_CHIP_GAP, ...flag } : { x: x + across + CARD_END + flagRoom - CHIP_MARGIN - flag.width, y: (height - flag.height) / 2, ...flag });
  };
  switch (chosen) {
    case 'icon-left': {
      const titleX = (iconId ? 144 : 32) + numberRoom;
      const whole = widened(Math.max((content?.width ?? ONE_ROW_WIDTH) + flagRoom + numberRoom, width ?? 0), words, titleX + CARD_END + flagRoom);
      const height = content?.height ?? rowHeight(true, titleHeight, captionHeight) + underRoom;
      putNumber({ x: NUMBER_CORNER, y: (height - NUMBER_SIZE) / 2, width: NUMBER_SIZE, height: NUMBER_SIZE });
      put(iconId, { x: 20 + numberRoom, y: (height - 100) / 2, width: 100, height: 100 });
      putText(height, titleX, whole - titleX - CARD_END - flagRoom);
      return { size: { width: whole, height }, boxes };
    }
    case 'icon-top': {
      // Icon-top is not covered by `lineHeight` (P2 Risks): its boxes keep the legacy two-line box.
      const titleHeight = LABEL_HEIGHT * legacyLines(children.find((child) => child.id === titleId)?.content);
      const captionBox = captionId ? CAPTION_HEIGHT * legacyLines(children.find((child) => child.id === captionId)?.content) : 0;
      const captionHeight = content?.isCaptionOneLine ? Math.min(CAPTION_HEIGHT, captionBox) : captionBox;
      const whole = widened(content?.width ?? ICON_TOP_WIDTH, words, 48);
      put(iconId, { x: (whole - 120) / 2, y: 28, width: 120, height: 120 });
      putNumber({ x: (whole - 120) / 2 - NUMBER_BEFORE_ICON, y: NUMBER_OVER_ICON, width: NUMBER_SIZE, height: NUMBER_SIZE });
      const added = titleHeight - LABEL_HEIGHT;
      const below = captionUnderIcon(captionHeight, added);
      // A label that may take two lines but has one here: the card is as high as for one.
      const wanted = content?.height === undefined ? undefined : content.height - (isChip ? TOP_CHIP_ROOM : 0);
      const spare = bodyId || wanted === undefined ? 0 : Math.min(added, Math.max(0, below.height + below.added - wanted));
      // Both are drawn from the top of their box, the caption where the label has two lines (`icon-top-text.ts`).
      put(titleId, { x: 24, y: 176, width: whole - 48, height: titleHeight });
      put(captionId, { x: 24, y: below.y + (added > 0 ? LABEL_LINE : 0), width: whole - 48, height: captionBox });
      const bodyHigh = cardBodyHeight(children.find((child) => child.id === bodyId), whole - 48, 120, measuring);
      put(bodyId, { x: 24, y: 248 + added, width: whole - 48, height: bodyHigh });
      const own = (bodyId ? 392 + added + bodyHigh - 120 : below.height + (spare > 0 ? added - spare : below.added)) + (isChip ? TOP_CHIP_ROOM : 0);
      const height = Math.max(own, content?.height ?? 0);
      // A chip stands in the middle under the words; a tag in the old way overhangs the top right corner.
      const chip = { width: flag.width * TOP_CHIP, height: flag.height * TOP_CHIP };
      put(flagId, isChip ? { x: (whole - chip.width) / 2, y: height - ICON_TOP_MARGIN - chip.height, ...chip } : { x: whole + 16 - flag.width, y: 20, ...FLAG_SIZE });
      return { size: { width: whole, height }, boxes };
    }
    case 'icon-title-body': {
      const partOf = (id: string | undefined): Element | undefined => children.find((child) => child.id === id);
      return iconTitleBodyLayout({ icon: iconId, title: partOf(titleId), body: partOf(bodyId), flag: flagId }, FLAG_SIZE, measuring);
    }
    case 'title-only': {
      const whole = widened(Math.max((content?.width ?? ONE_ROW_WIDTH) + flagRoom + numberRoom, width ?? 0), words, 32 + numberRoom + CARD_END + flagRoom);
      const height = content?.height ?? rowHeight(false, titleHeight, captionHeight) + underRoom;
      putNumber({ x: NUMBER_CORNER, y: (height - NUMBER_SIZE) / 2, width: NUMBER_SIZE, height: NUMBER_SIZE });
      putText(height, 32 + numberRoom, whole - 32 - CARD_END - flagRoom - numberRoom);
      return { size: { width: whole, height }, boxes };
    }
    case 'stop':
      return stopLayout(card, children, width, measuring);
    case 'text':
      return textCardLayout(card, children, measuring);
  }
}

/**
 * Words without a card that have a caption, or stand beside some that do (then the
 * content says a `height`): the label as large as on a card, the caption under it.
 * Until then the card is as large as its label, which is drawn as a loose text.
 */
function textCardLayout(card: Element, children: readonly Element[], measuring: Measuring): CompositeLayout {
  const content = card.content.kind === 'card' ? card.content : undefined;
  const title = children.find(({ id }) => id === content?.titleId);
  const caption = children.find(({ id }) => id === content?.captionId);
  const flag = children.find(({ id }) => id === content?.flagId);
  const badge = children.find(({ id }) => id === content?.numberId);
  if (title?.content.kind !== 'text') throw new Error(`"${card.id}": a card of the variant "text" needs a title`);
  const { text, style, lines } = title.content;
  if (!caption && !flag && !badge && content?.height === undefined) {
    const size = childTextSize(title, title.content, style === 'title' ? LABEL_HEIGHT : kindSpec('text').baseSize.height, lines, measuring);
    return { size, boxes: { [title.id]: { x: 0, y: 0, ...size } } };
  }
  const label = childTextSize(title, title.content, LABEL_HEIGHT, lines, measuring);
  const below = caption?.content.kind === 'text' ? childTextSize(caption, caption.content, CAPTION_HEIGHT, content?.isCaptionOneLine ? 1 : caption.content.lines, measuring) : { width: 0, height: 0 };
  // Its type follows a box for two lines also where it has one.
  const spare = content?.isCaptionOneLine ? CAPTION_HEIGHT * boxLines(caption?.content) - below.height : 0;
  // Its `width` is the whole of it, with the room of a chip at the right end.
  const flagWidth = flag ? (content?.flagWidth ?? FLAG_SIZE.width) : 0;
  const room = flag ? flagRoomFor(flagWidth) : 0;
  const lead = badge ? NUMBER_ROOM : 0;
  const width = Math.max((content?.width ?? 0) - room - lead, label.width, below.width);
  const height = content?.height ?? (lines === 2 ? CAPTIONED_TEXT.two : CAPTIONED_TEXT.one) + Math.max(0, below.height - CAPTION_HEIGHT);
  // Beside texts with a caption the label stands as high as theirs; where none has one it stands in the middle.
  const at = rowText(height, label.height, below.height || (height >= CAPTIONED_TEXT.one ? CAPTION_HEIGHT : 0));
  const isCentred = content?.align === 'center';
  // The words of an unstyled label stand in the middle of its box, so on the left they start after its padding.
  const indent = style === 'title' ? 0 : (STATEMENT_PADDING / 2) * LABEL_HEIGHT;
  const whole = (isCentred ? width : width + indent) + room + lead;
  const boxes: Record<string, Box> = { [title.id]: { x: lead + (isCentred ? (width - label.width) / 2 : 0), width: label.width, ...at.title } };
  if (caption) boxes[caption.id] = { x: lead + (isCentred ? (width - below.width) / 2 : indent), width: below.width, y: at.caption.y - spare / 2, height: below.height + spare };
  if (badge) boxes[badge.id] = { x: 0, y: (height - NUMBER_SIZE) / 2, width: NUMBER_SIZE, height: NUMBER_SIZE };
  if (flag) boxes[flag.id] = { x: whole - flagWidth, y: (height - CHIP_HEIGHT) / 2, width: flagWidth, height: CHIP_HEIGHT };
  return { size: { width: whole, height }, boxes };
}

/**
 * Children's boxes as fractions of their composite. Measured at the composite's
 * natural size, so it looks the same in every still and at every size. `gone`: what
 * its own parent is laid out without, which decides the width it gets there.
 */
export function childLayout(parent: Element, elements: readonly Element[], held?: ReadonlySet<string>, gone: ReadonlySet<string> = NONE_HELD, measuring: Measuring = ESTIMATE_MEASURING): Record<string, ElementState> {
  const laid = held ? withoutHeld(parent, elements, held) : elements;
  const { size, boxes } = compositeLayout(parent, laid, assignedWidth(parent, gone.size > 0 ? elements.filter(({ id }) => !gone.has(id)) : elements, measuring), measuring);
  const whole = { x: 0, y: 0, width: size.width, height: size.height };
  const relative: Record<string, ElementState> = {};
  for (const [id, box] of Object.entries(boxes)) relative[id] = toRelative({ ...box, opacity: 1 }, whole);
  return relative;
}

/**
 * The width a nested composite is drawn at, scaled to its natural height: the
 * box its own parent gives it (a list stretches its rows to one width).
 */
function assignedWidth(element: Element, elements: readonly Element[], measuring: Measuring): number | undefined {
  const parent = element.parentId ? elements.find((item) => item.id === element.parentId) : undefined;
  if (!parent) return undefined;
  const box = compositeLayout(parent, elements, undefined, measuring).boxes[element.id];
  if (!box || box.height <= 0) return undefined;
  return (box.width * naturalSize(element, elements, measuring).height) / box.height;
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
  measuring: Measuring = ESTIMATE_MEASURING,
): Record<string, ElementState> {
  if (!elements.some((element) => element.parentId != null)) return states;
  const next = { ...states };
  for (const parent of parentOrder(elements)) {
    if (!next[parent.id] || childrenOf(elements, parent.id).length === 0) continue;
    const room = rooms[parent.id];
    const layout = childLayout(parent, elements, room === 'shown' ? held : gone, gone, measuring);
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
