import { canHaveChildren, kindSpec } from '../kinds';
import { ESTIMATE_MEASURING, measuredSize, type Measuring } from '../measure';
import { childrenOf } from '../nesting';
import type { Element } from '../types';
import type { Size } from './arrange';
import { requireElement, type StoryDraft } from './builder';
import { roomSize } from './boxes';
import { compositeLayout, displayName, naturalSize, partId, roomElements, textFont } from './children';
import { shownId } from './place-forms';
import { measureStat } from './stat-size';
import type { PlaceForm, PlaceSize } from './place-types';

/** Smallest font on the frame, in design pixels. */
export const MIN_TEXT = 20;
/** Largest font of a label in a tile, in design pixels. */
export const LARGEST_LABEL = 72;
/** Largest label of a loose text or an `icon-top` card with a `size`, and largest icon, in design pixels. */
export const LOOSE_LABEL: Readonly<Record<Exclude<PlaceSize, 'small'>, number>> = { normal: 56, large: 72, hero: 72 };
export const LARGEST_ICON = 360;
/** Smallest icon on the frame, in design pixels. */
export const MIN_ICON = 48;
/** Smallest scale of an element with nothing to read: a shape, a plate, an empty composite. */
const MIN_PLAIN = 0.3;
/** Box height of a text at natural size. */
const STATEMENT_HEIGHT = kindSpec('text').baseSize.height;
const TITLE_HEIGHT = 64;
/** A text at the size of a line in a list, as a share of its size at large. */
export const LIST_TEXT = TITLE_HEIGHT / STATEMENT_HEIGHT;
/** How much larger the texts of a list are drawn when they have the body to themselves: there is room. */
export const ALONE_GROWTH = 1.5;
/** Font size of a text as a title. */
export const TITLE_LABEL = textFont(STATEMENT_HEIGHT);
/** The player gives these kinds a fixed type size, whatever their box, so their text would not shrink with it. A `stat` or `chip` with `sizedBy: 'box'` is not one of them. */
const FIXED_TYPE: ReadonlySet<string> = new Set(['stat', 'chip', 'detail', 'copy', 'chapter', 'lane', 'icon-label', 'legend']);

/** The type of a chip with `sizedBy: 'box'`, as a share of its height. The player draws it so. */
export const CHIP_FONT = 0.5;

/** What the layouts need to know about one item. */
export interface ItemSpec {
  /** Natural size in canvas units. */
  size: Size;
  /** The smallest share of `size` at which it can still be read. */
  min: number;
  /** How messages name the item. */
  name: string;
  /** Width of its icon at `size`, when it shows one. */
  icon?: number;
  /** Font size of its label at `size`, when it shows one that scales. */
  font?: number;
  /** A tile, shaped for its cell: the scale at which its label is as large as a label gets. */
  most?: number;
  /** A text, an icon or an icon over its label: no shape of its own to fill a cell, so with a `size` it grows with the cell (`LOOSE_LABEL`, `LARGEST_ICON`). */
  isOpen?: true;
  /** Words and nothing else: no card, icon, caption or mark. */
  isText?: true;
  /** Its column is clearly wider than the narrowest (`isWideTrack`): it is the one to notice, so its label may be as large as with `large`. */
  isWide?: true;
}

/**
 * The natural size of an element in a form (a group: for the room it has in `draft`), scaled with the camera window (`unit`
 * is the window's width over the frame's), and the smallest scale that can be read. `measuring`: what its words are measured
 * with (omitted: the estimate; boxes with a room keep their room's size).
 */
export function itemSpec(draft: StoryDraft, id: string, form: PlaceForm, unit: number, measuring: Measuring = ESTIMATE_MEASURING): ItemSpec {
  const element = requireElement(draft, id);
  const shown = shownElement(draft, element, form);
  const natural = draft.rooms[shown.id] ? roomSize(draft, shown.id) : placedSize(shown, shown.content.kind === 'card' ? roomElements(draft, shown) : draft.elements, measuring);
  return {
    size: { width: natural.width * unit, height: natural.height * unit },
    min: smallestScale(shown, roomElements(draft, shown), natural, unit, measuring),
    name: displayName(draft.elements, id),
    ...iconWidth(shown, draft.elements, unit, measuring),
    ...labelFont(shown, roomElements(draft, shown), natural, unit, measuring),
    ...(isOpen(shown) ? { isOpen: true as const } : {}),
    ...(isTextOnly(shown, roomElements(draft, shown)) ? { isText: true as const } : {}),
    ...tileMost(shown, roomElements(draft, shown), natural, measuring),
  };
}

/** Width of the icon the element is or shows, at its natural size. */
function iconWidth(element: Element, elements: readonly Element[], unit: number, measuring: Measuring): Pick<ItemSpec, 'icon'> {
  if (element.content.kind === 'icon') return { icon: naturalSize(element, elements, measuring).width * unit };
  const part = partId(elements, element, 'icon');
  const box = part ? compositeLayout(element, elements, undefined, measuring).boxes[part] : undefined;
  return box ? { icon: box.width * unit } : {};
}

/** Font size of the label of a text, a stat, a card, a group or a label with points drawn at `size`. */
function labelFont(element: Element, elements: readonly Element[], size: Size, unit: number, measuring: Measuring): Pick<ItemSpec, 'font'> {
  const { content } = element;
  if (content.kind === 'text') return content.style === 'body' ? {} : { font: textFont(size.height, content.lines, content.lineHeight) * unit };
  if (content.kind === 'stat' && content.sizedBy === 'box') {
    const { font } = measureStat(content, measuring);
    return font ? { font: font * unit } : {};
  }
  const hasLabel = content.kind === 'card' || content.kind === 'group' || (content.kind === 'list' && content.surface === 'none');
  const title = hasLabel ? partId(elements, element, 'title') : undefined;
  const part = title ? elements.find((each) => each.id === title) : undefined;
  const box = title ? compositeLayout(element, elements, undefined, measuring).boxes[title] : undefined;
  return part && box ? labelFont(part, elements, box, unit, measuring) : {};
}

/** Words alone: a text, or one whose caption and marks come later. */
function isTextOnly(element: Element, elements: readonly Element[]): boolean {
  const { content } = element;
  if (content.kind === 'card' && content.variant === 'text') return childrenOf(elements, element.id).every(({ id }) => id === content.titleId);
  return isPlainText(element);
}

const isPlainText = ({ content }: Element): boolean => content.kind === 'text' && content.style !== 'body';
const isOpen = (element: Element): boolean =>
  element.content.kind === 'icon' || isPlainText(element) || (element.content.kind === 'card' && (element.content.variant === 'icon-top' || element.content.variant === 'text'));

function tileMost(element: Element, elements: readonly Element[], size: Size, measuring: Measuring): Pick<ItemSpec, 'most'> {
  const { content } = element;
  if (content.kind === 'stat' && content.sizedBy === 'box') {
    const { most } = measureStat(content, measuring);
    return most ? { most } : {};
  }
  if ((content.kind !== 'card' && content.kind !== 'group') || content.height === undefined || isOpen(element)) return {};
  const { font } = labelFont(element, elements, size, 1, measuring);
  return font ? { most: LARGEST_LABEL / font } : {};
}

/** The element itself, or the part of it that the form shows. */
function shownElement(draft: StoryDraft, element: Element, form: PlaceForm): Element {
  return requireElement(draft, shownId(draft, element.id, form));
}

/** Natural size in design pixels. A statement or a title is as wide as its words, with no minimum, so it can be centred and aligned by them. */
function placedSize(element: Element, elements: readonly Element[], measuring: Measuring): Size {
  const { content } = element;
  if (content.kind !== 'text' || content.style === 'body') return naturalSize(element, elements, measuring);
  const height = content.style === 'title' ? TITLE_HEIGHT : STATEMENT_HEIGHT;
  return measuredSize(measuring, content.text, content.style === 'title' ? 'title' : 'statement', height, content.lines, element.look?.weight, undefined, content.lineHeight);
}

/** The smallest share of `size` at which the element and each of its parts can still be read. */
export function smallestScale(element: Element, elements: readonly Element[], size: Size, unit: number, measuring: Measuring = ESTIMATE_MEASURING): number {
  const { content } = element;
  if (content.kind === 'stat' && content.sizedBy === 'box') {
    const natural = measureStat(content, measuring);
    return (natural.min * natural.size.height) / size.height;
  }
  if (content.kind === 'chip' && content.sizedBy === 'box') return MIN_TEXT / (CHIP_FONT * size.height);
  if (FIXED_TYPE.has(content.kind) || (content.kind === 'text' && content.style === 'body')) return 1 / Math.min(unit, 1);
  if (content.kind === 'text') return MIN_TEXT / textFont(size.height, content.lines, content.lineHeight);
  if (content.kind === 'icon') return MIN_ICON / size.width;
  const parts = canHaveChildren(content) ? partSizes(element, elements, size, measuring) : [];
  // Markers and their labels are as large on the frame whatever the size of their map, so they set no limit.
  const limiting = content.kind === 'map' ? parts.filter((part) => part.element.content.kind === 'map-region') : parts;
  if (limiting.length === 0) return MIN_PLAIN;
  return Math.max(...limiting.map((part) => smallestScale(part.element, elements, part.size, unit, measuring)));
}

/** The size of each part when the composite is drawn at `size`. */
function partSizes(element: Element, elements: readonly Element[], size: Size, measuring: Measuring): Array<{ element: Element; size: Size }> {
  const natural = compositeLayout(element, elements, undefined, measuring).size;
  const layout = compositeLayout(element, elements, (size.width * natural.height) / size.height, measuring);
  const across = size.width / layout.size.width;
  const down = size.height / layout.size.height;
  return childrenOf(elements, element.id).flatMap((child) => {
    const box = layout.boxes[child.id];
    return box ? [{ element: child, size: { width: box.width * across, height: box.height * down } }] : [];
  });
}
