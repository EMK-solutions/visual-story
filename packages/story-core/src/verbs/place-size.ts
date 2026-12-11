import { canHaveChildren, kindSpec } from '../kinds';
import { childrenOf } from '../nesting';
import type { Element } from '../types';
import type { Size } from './arrange';
import { requireElement, type StoryDraft } from './builder';
import { STATEMENT_FONT, compositeLayout, elementTitle, naturalSize, partId, textWidth } from './children';
import type { PlaceForm } from './place-types';

/** Smallest font on the frame, in design pixels. */
export const MIN_TEXT = 20;
/** Smallest icon on the frame, in design pixels. */
export const MIN_ICON = 48;
/** Smallest scale of an element with nothing to read: a shape, a plate, an empty composite. */
const MIN_PLAIN = 0.3;
/** Box height of a text at natural size. */
const STATEMENT_HEIGHT = kindSpec('text').baseSize.height;
const TITLE_HEIGHT = 64;
/** The player gives these kinds a fixed type size, whatever their box, so their text would not shrink with it. */
const FIXED_TYPE: ReadonlySet<string> = new Set(['stat', 'chip', 'detail', 'copy', 'chapter', 'lane', 'icon-label']);

/** What the layouts need to know about one item. */
export interface ItemSpec {
  /** Natural size in canvas units. */
  size: Size;
  /** The smallest share of `size` at which it can still be read. */
  min: number;
  /** How messages name the item. */
  name: string;
}

/**
 * The natural size of an element in a form, scaled with the camera window (`unit`
 * is the window's width over the frame's), and the smallest scale that can be read.
 */
export function itemSpec(draft: StoryDraft, id: string, form: PlaceForm, unit: number): ItemSpec {
  const element = requireElement(draft, id);
  const shown = shownElement(draft, element, form);
  const natural = placedSize(shown, draft.elements);
  return {
    size: { width: natural.width * unit, height: natural.height * unit },
    min: smallestScale(shown, draft.elements, natural, unit),
    name: nameOf(draft, id),
  };
}

/** How messages name an element: its title, or its id when it has none (an icon's title is its reference). */
export function nameOf(draft: StoryDraft, id: string): string {
  const title = elementTitle(draft.elements, requireElement(draft, id));
  return title && !title.includes(':') ? title : id;
}

/** The element itself, or the part of it that the form shows. */
function shownElement(draft: StoryDraft, element: Element, form: PlaceForm): Element {
  if (form === 'whole') return element;
  if (form === 'box' || form === 'container') throw new Error(`the form "${form}" of "${element.id}" is not supported yet`);
  const part = partId(draft.elements, element, form);
  if (!part) throw new Error(`"${element.id}" has no ${form} to show`);
  return requireElement(draft, part);
}

/** Natural size in design pixels. A statement or a title is as wide as its words, with no minimum, so it can be centred and aligned by them. */
function placedSize(element: Element, elements: readonly Element[]): Size {
  const { content } = element;
  if (content.kind !== 'text' || content.style === 'body') return naturalSize(element, elements);
  const height = content.style === 'title' ? TITLE_HEIGHT : STATEMENT_HEIGHT;
  return { width: textWidth(content.text, height), height };
}

/** The smallest share of `size` at which the element and each of its parts can still be read. */
export function smallestScale(element: Element, elements: readonly Element[], size: Size, unit: number): number {
  const { content } = element;
  if (FIXED_TYPE.has(content.kind) || (content.kind === 'text' && content.style === 'body')) return 1 / Math.min(unit, 1);
  if (content.kind === 'text') return MIN_TEXT / (STATEMENT_FONT * size.height);
  if (content.kind === 'icon') return MIN_ICON / size.width;
  const parts = canHaveChildren(content) ? childrenOf(elements, element.id) : [];
  if (parts.length === 0) return MIN_PLAIN;
  return Math.max(...partSizes(element, elements, size).map((part) => smallestScale(part.element, elements, part.size, unit)));
}

/** The size of each part when the composite is drawn at `size`. */
function partSizes(element: Element, elements: readonly Element[], size: Size): Array<{ element: Element; size: Size }> {
  const natural = compositeLayout(element, elements).size;
  const layout = compositeLayout(element, elements, (size.width * natural.height) / size.height);
  const across = size.width / layout.size.width;
  const down = size.height / layout.size.height;
  return childrenOf(elements, element.id).flatMap((child) => {
    const box = layout.boxes[child.id];
    return box ? [{ element: child, size: { width: box.width * across, height: box.height * down } }] : [];
  });
}
