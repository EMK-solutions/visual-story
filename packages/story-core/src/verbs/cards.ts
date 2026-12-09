import { z } from 'zod';
import type { CardVariant, Element, ElementFit, ToneRole } from '../types';

/**
 * Script shorthand for a card: its parts written inline. `expandCards` turns it
 * into a `card` element and one child element per part (`<id>-icon`,
 * `<id>-title`, `<id>-body`), so the parts can later move on their own.
 */
export interface InlineCardContent {
  kind: 'card';
  icon?: string;
  title: string;
  body?: string;
  variant?: CardVariant;
}

export interface InlineCardElement {
  id: string;
  content: InlineCardContent;
  tone?: ToneRole;
  fit?: ElementFit;
  parentId?: string;
}

/** An element as a script may declare it. */
export type ScriptElement = Element | InlineCardElement;

export const cardVariant = z.enum(['icon-left', 'icon-top', 'icon-title-body', 'title-only']);

export const inlineCardContent = z.object({
  kind: z.literal('card'),
  icon: z.string().min(1).optional(),
  title: z.string().min(1),
  body: z.string().min(1).optional(),
  variant: cardVariant.optional(),
});

export function isInlineCard(element: ScriptElement): element is InlineCardElement {
  return element.content.kind === 'card' && 'title' in element.content;
}

/** Script elements → project elements: every inline card becomes a card and its parts. */
export function expandCards(elements: readonly ScriptElement[]): Element[] {
  return elements.flatMap((element) => (isInlineCard(element) ? cardElements(element) : [element]));
}

/** A card element and its part elements. The icon takes the card's tone. */
export function cardElements(card: InlineCardElement): Element[] {
  const { content } = card;
  const iconId = content.icon ? `${card.id}-icon` : undefined;
  const titleId = `${card.id}-title`;
  const bodyId = content.body ? `${card.id}-body` : undefined;
  const frame: Element = {
    id: card.id,
    content: {
      kind: 'card',
      ...(content.variant ? { variant: content.variant } : {}),
      ...(iconId ? { iconId } : {}),
      titleId,
      ...(bodyId ? { bodyId } : {}),
    },
    ...(card.tone ? { tone: card.tone } : {}),
    ...(card.fit ? { fit: card.fit } : {}),
    ...(card.parentId ? { parentId: card.parentId } : {}),
  };
  const parts: Element[] = [];
  if (iconId && content.icon) {
    parts.push({ id: iconId, parentId: card.id, content: { kind: 'icon', icon: content.icon }, ...(card.tone ? { tone: card.tone } : {}) });
  }
  parts.push({ id: titleId, parentId: card.id, content: { kind: 'text', text: content.title, tone: 'dark', style: 'title' } });
  if (bodyId && content.body) {
    parts.push({ id: bodyId, parentId: card.id, content: { kind: 'text', text: content.body, tone: 'dark', style: 'body' } });
  }
  return [frame, ...parts];
}
