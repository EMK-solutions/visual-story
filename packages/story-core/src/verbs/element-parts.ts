import { kindTitle } from '../kinds';
import type { Element, IconShape, TextAlign } from '../types';

/** What an element's parts are called, and how they line up with it. */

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
        : content.kind === 'marker'
        ? { title: content.nameId }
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
  if (element.look?.text?.align) return element.look.text.align;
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
