import { z } from 'zod';
import { isInlineMap, mapElements, type InlineMapElement } from './map-elements';
import type { CardSurface, CardVariant, Element, ElementFit, IconShape, ListMarker, TextAlign, ToneRole } from '../types';

/**
 * Script shorthands for composites: a card, a list or a map with its parts written
 * inline. `expandCards` turns each into the composite element and one child
 * element per part, so the parts can later move on their own.
 *
 * - A card's parts: `<id>-icon`, `<id>-title`, `<id>-body`, `<id>-flag`, `<id>-caption`.
 * - A list's parts: `<id>-title`, and one row per item, `<id>-1`, `<id>-2`, …
 * - A map's parts: see `map-elements.ts`.
 */

/** A status from the shared vocabulary: it picks the card's icon and tone. */
export type CardStatus = 'done' | 'in-progress' | 'todo' | 'blocked';

export const STATUS_LOOK: Readonly<Record<CardStatus, { icon: string; tone: ToneRole }>> = {
  done: { icon: 'lucide:circle-check', tone: 'positive' },
  'in-progress': { icon: 'lucide:circle-dot', tone: 'warning' },
  todo: { icon: 'lucide:circle', tone: 'neutral' },
  blocked: { icon: 'lucide:octagon-x', tone: 'negative' },
};

export interface InlineFlag {
  text: string;
  icon?: string;
  tone?: ToneRole;
}

export interface InlineCardContent {
  kind: 'card';
  icon?: string;
  title: string;
  body?: string;
  /** A `stop` and a `text` have parts an inline card can't name; they are written as elements. */
  variant?: Exclude<CardVariant, 'stop' | 'text'>;
  /** Sets the icon and tone from the status vocabulary, unless they are given. */
  status?: CardStatus;
  /** A small tag at the card's right end. A string is its text, in the `warning` tone. */
  flag?: string | InlineFlag;
  /** Title and body alignment. Omitted: `center` for `icon-top`, else `left`. */
  align?: TextAlign;
  /** The icon's backdrop. Omitted: `circle`. */
  iconShape?: IconShape;
  /** `none`: no fill or shadow behind the parts. Omitted: `card`. */
  surface?: CardSurface;
  /** Natural width of a one-row or `icon-top` card, in design pixels, for a long title. Omitted: 440, or 320 for `icon-top`. */
  width?: number;
  /** Natural height of a one-row card, in design pixels. Omitted: 140, or 120 without an icon. Of an `icon-top` card: its least height, the parts at the top. */
  height?: number;
  /** The title may wrap onto two lines. Omitted: one line. */
  titleLines?: 2;
  /** A second line under the title: the part `<id>-caption`. Not together with a `body`. */
  caption?: string;
  /** The caption may wrap onto two lines. Omitted: one line. */
  captionLines?: 2;
  /** With `captionLines`: it has one line here, and may take two in a later picture (`shapes`). */
  isCaptionOneLine?: true;
  /** The number on its badge: the part `<id>-number`, a round chip of 56 px that follows its box in size. */
  number?: number;
  /** Width of the flag, in design pixels; its chip then follows its box in size (`sizedBy`), and stands under the label of an `icon-top` card. Omitted: 140. */
  flagWidth?: number;
  /** With `flagWidth`, on a one-row card: the chip stands under the words, which makes the card narrower and higher. Omitted: at the right end. */
  isFlagUnder?: true;
}

/** A list item: plain text, or a one-row card (icon, status, flag). */
export type InlineListItem = string | Omit<InlineCardContent, 'kind' | 'body' | 'variant' | 'align' | 'width' | 'height' | 'titleLines' | 'caption' | 'captionLines' | 'isCaptionOneLine' | 'number' | 'flagWidth' | 'isFlagUnder'>;

export interface InlineListContent {
  kind: 'list';
  title?: string;
  items: InlineListItem[];
  marker?: ListMarker;
}

interface InlineBase {
  id: string;
  tone?: ToneRole;
  fit?: ElementFit;
  parentId?: string;
}

export interface InlineCardElement extends InlineBase {
  content: InlineCardContent;
}

export interface InlineListElement extends InlineBase {
  content: InlineListContent;
}

/** An element as a script may declare it. */
export type ScriptElement = Element | InlineCardElement | InlineListElement | InlineMapElement;

const tone = z.enum(['primary', 'accent', 'neutral', 'surface', 'ink', 'positive', 'warning', 'negative']);
export const cardVariant = z.enum(['icon-left', 'icon-top', 'icon-title-body', 'title-only']);
const iconShape = z.enum(['circle', 'rounded', 'square', 'outline', 'plain']);
const status = z.enum(['done', 'in-progress', 'todo', 'blocked']);
const flag = z.union([z.string().min(1), z.object({ text: z.string().min(1), icon: z.string().min(1).optional(), tone: tone.optional() })]);

export const inlineCardContent = z.object({
  kind: z.literal('card'),
  icon: z.string().min(1).optional(),
  title: z.string().min(1),
  body: z.string().min(1).optional(),
  variant: cardVariant.optional(),
  status: status.optional(),
  flag: flag.optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
  iconShape: iconShape.optional(),
  surface: z.enum(['card', 'none']).optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  titleLines: z.literal(2).optional(),
  caption: z.string().min(1).optional(),
  captionLines: z.literal(2).optional(),
  isCaptionOneLine: z.literal(true).optional(),
  number: z.number().int().positive().optional(),
  flagWidth: z.number().positive().optional(),
  isFlagUnder: z.literal(true).optional(),
});

const listItem = z.union([
  z.string().min(1),
  z.object({
    icon: z.string().min(1).optional(),
    title: z.string().min(1),
    status: status.optional(),
    flag: flag.optional(),
    iconShape: iconShape.optional(),
  }),
]);

export const inlineListContent = z.object({
  kind: z.literal('list'),
  title: z.string().min(1).optional(),
  items: z.array(listItem).min(1),
  marker: z.enum(['bullet', 'number', 'none']).optional(),
});

export function isInlineCard(element: ScriptElement): element is InlineCardElement {
  return element.content.kind === 'card' && 'title' in element.content;
}

export function isInlineList(element: ScriptElement): element is InlineListElement {
  return element.content.kind === 'list' && 'items' in element.content;
}

/**
 * Script elements → project elements. Inline cards, lists and maps become composites
 * and their parts. In a script, `icon-label` and `detail` are written as cards too
 * (`icon-left` and `icon-title-body`), so their icon and title can leave them.
 */
export function expandCards(elements: readonly ScriptElement[]): Element[] {
  return elements.flatMap((element) => {
    if (isInlineCard(element)) return cardElements(element);
    if (isInlineList(element)) return listElements(element);
    if (isInlineMap(element)) return mapElements(element);
    const aliased = cardAlias(element);
    return aliased ? cardElements(aliased) : [element];
  });
}

function cardAlias(element: Element): InlineCardElement | null {
  const { content } = element;
  const base = {
    id: element.id,
    ...(element.tone ? { tone: element.tone } : {}),
    ...(element.fit ? { fit: element.fit } : {}),
    ...(element.parentId ? { parentId: element.parentId } : {}),
  };
  if (content.kind === 'icon-label') return { ...base, content: { kind: 'card', icon: content.icon, title: content.label } };
  if (content.kind === 'detail') {
    return { ...base, content: { kind: 'card', icon: content.icon, title: content.title, body: content.body } };
  }
  return null;
}

/** A card element and its part elements. The icon takes the card's tone. */
export function cardElements(card: InlineCardElement): Element[] {
  const { content } = card;
  if (content.caption !== undefined && content.body !== undefined) throw new Error(`"${card.id}": a card has a "caption" or a "body", not both`);
  const look = content.status ? STATUS_LOOK[content.status] : undefined;
  const icon = content.icon ?? look?.icon;
  const cardTone = card.tone ?? look?.tone;
  const flagContent = typeof content.flag === 'string' ? { text: content.flag } : content.flag;
  const iconId = icon ? `${card.id}-icon` : undefined;
  const titleId = `${card.id}-title`;
  const bodyId = content.body ? `${card.id}-body` : undefined;
  const captionId = content.caption !== undefined ? `${card.id}-caption` : undefined;
  const flagId = flagContent ? `${card.id}-flag` : undefined;
  const numberId = content.number !== undefined ? `${card.id}-number` : undefined;
  const frame: Element = {
    id: card.id,
    content: {
      kind: 'card',
      ...(content.variant ? { variant: content.variant } : {}),
      ...(iconId ? { iconId } : {}),
      titleId,
      ...(bodyId ? { bodyId } : {}),
      ...(flagId ? { flagId } : {}),
      ...(flagId && content.flagWidth !== undefined ? { flagWidth: content.flagWidth, ...(content.isFlagUnder ? { isFlagUnder: true as const } : {}) } : {}),
      ...(captionId ? { captionId } : {}),
      ...(numberId ? { numberId } : {}),
      ...(captionId && content.isCaptionOneLine ? { isCaptionOneLine: true as const } : {}),
      ...(content.align ? { align: content.align } : {}),
      ...(content.iconShape ? { iconShape: content.iconShape } : {}),
      ...(content.surface ? { surface: content.surface } : {}),
      ...(content.width !== undefined ? { width: content.width } : {}),
      ...(content.height !== undefined ? { height: content.height } : {}),
    },
    ...(cardTone ? { tone: cardTone } : {}),
    ...(card.fit ? { fit: card.fit } : {}),
    ...(card.parentId ? { parentId: card.parentId } : {}),
  };
  const parts: Element[] = [];
  if (iconId && icon) parts.push({ id: iconId, parentId: card.id, content: { kind: 'icon', icon }, ...(cardTone ? { tone: cardTone } : {}) });
  parts.push({ id: titleId, parentId: card.id, content: { kind: 'text', text: content.title, tone: 'dark', style: 'title', ...(content.titleLines ? { lines: content.titleLines } : {}) } });
  if (bodyId && content.body) {
    parts.push({ id: bodyId, parentId: card.id, content: { kind: 'text', text: content.body, tone: 'dark', style: 'body' } });
  }
  if (captionId && content.caption !== undefined) {
    parts.push({ id: captionId, parentId: card.id, content: { kind: 'text', text: content.caption, tone: 'dark', style: 'caption', ...(content.captionLines ? { lines: content.captionLines } : {}) } });
  }
  if (numberId && content.number !== undefined) {
    parts.push({ id: numberId, parentId: card.id, content: { kind: 'chip', text: String(content.number), sizedBy: 'box' }, tone: 'primary' });
  }
  if (flagId && flagContent) {
    parts.push({
      id: flagId,
      parentId: card.id,
      content: { kind: 'chip', text: flagContent.text, ...(flagContent.icon ? { icon: flagContent.icon } : {}), ...(content.flagWidth !== undefined ? { sizedBy: 'box' as const } : {}) },
      tone: flagContent.tone ?? 'warning',
    });
  }
  return [frame, ...parts];
}

/** A list element, its title and one row per item. A text item is a styled `text`; an item with an icon or status is a card. */
export function listElements(list: InlineListElement): Element[] {
  const { content } = list;
  const titleId = content.title ? `${list.id}-title` : undefined;
  const frame: Element = {
    id: list.id,
    content: { kind: 'list', ...(titleId ? { titleId } : {}), ...(content.marker ? { marker: content.marker } : {}) },
    ...(list.tone ? { tone: list.tone } : {}),
    ...(list.parentId ? { parentId: list.parentId } : {}),
  };
  const parts: Element[] = [];
  if (titleId && content.title) parts.push({ id: titleId, parentId: list.id, content: { kind: 'text', text: content.title, tone: 'dark', style: 'title' } });
  content.items.forEach((item, index) => {
    const id = `${list.id}-${index + 1}`;
    if (typeof item === 'string') {
      parts.push({ id, parentId: list.id, content: { kind: 'text', text: item, tone: 'dark', style: 'title' } });
      return;
    }
    parts.push(...cardElements({ id, parentId: list.id, content: { kind: 'card', ...item } }));
  });
  return [frame, ...parts];
}
