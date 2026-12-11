import type { SpecItem, SpecLook } from '../storyboard-spec';
import type { IconShape } from '../types';
import type { ScriptElement } from './cards';
import type { PlaceForm } from './place-types';

/**
 * What an element of a storyboard is made of, from every look the spec asks it
 * for. Content is fixed for a whole story, so an element that is an icon now and a
 * card later is a card from the start, shown as its icon first.
 */

/**
 * A look as the cast resolves it. `icon-only`: the icon alone, on the backdrop its
 * other looks have (the side of a sidebar). `named`: whole, with the label next to
 * the icon (an icon that becomes a title).
 */
export type CastLook = Exclude<SpecLook, 'icon-label-left'> | 'icon-only' | 'named';

/** One picture that shows the element in a look. */
export interface LookUse {
  look: CastLook;
  /** It stands in a list: a column, or the items of a sidebar. */
  isStacked: boolean;
}

/** The element a set of looks asks for. */
export type ElementShape =
  | { kind: 'group' }
  | { kind: 'text'; isTitle: boolean }
  | { kind: 'icon'; iconShape: IconShape }
  | { kind: 'card'; variant: 'icon-left' | 'icon-top'; surface: 'card' | 'none'; iconShape: IconShape };

export type ContentResult = { shape: ElementShape; formOf: (look: CastLook) => PlaceForm } | { conflict: true };

const CARD_SHAPES: Partial<Record<CastLook, Extract<ElementShape, { kind: 'card' }>>> = {
  'icon-label': { kind: 'card', variant: 'icon-left', surface: 'card', iconShape: 'circle' },
  'icon-top': { kind: 'card', variant: 'icon-top', surface: 'none', iconShape: 'plain' },
  'icon-top-circle': { kind: 'card', variant: 'icon-top', surface: 'none', iconShape: 'circle' },
  'icon-top-outline': { kind: 'card', variant: 'icon-top', surface: 'none', iconShape: 'outline' },
};
/** A box can also stand as its text, or whole with its label; it has no icon to show. */
const BOX_PARTNERS: ReadonlySet<CastLook> = new Set<CastLook>(['box', 'container', 'text', 'icon-label', 'named']);
export const BOX_LOOKS: ReadonlySet<CastLook> = new Set<CastLook>(['box', 'container']);
/** The icon without its label. */
export const ICON_LOOKS: ReadonlySet<CastLook> = new Set<CastLook>(['icon', 'icon-bare', 'icon-only']);
/** Looks that can't be drawn without an icon. */
export const NEEDS_ICON: ReadonlySet<CastLook> = new Set<CastLook>(['icon', 'icon-bare', 'icon-only', 'icon-top', 'icon-top-circle', 'icon-top-outline']);

/** One element that can show in all these looks, and the form that shows each, or a conflict when there is none. */
export function contentFor(uses: readonly LookUse[]): ContentResult {
  const looks = new Set(uses.map((use) => use.look));
  const list = [...looks];
  if (list.some((look) => BOX_LOOKS.has(look))) {
    return list.every((look) => BOX_PARTNERS.has(look)) ? { shape: { kind: 'group' }, formOf: boxForm } : { conflict: true };
  }
  if (list.every((look) => look === 'text')) {
    return { shape: { kind: 'text', isTitle: uses.every((use) => use.isStacked) }, formOf: () => 'whole' };
  }
  const cards = list.filter((look) => CARD_SHAPES[look]);
  if (cards.length > 1) return { conflict: true };
  const card = cards[0] && CARD_SHAPES[cards[0]];
  if (card) {
    const isBare = card.variant === 'icon-left' && looks.has('icon-bare');
    return { shape: isBare ? { ...card, iconShape: 'plain' } : card, formOf: partForm };
  }
  if (looks.has('icon') && looks.has('icon-bare')) return { conflict: true };
  const iconShape = looks.has('icon') ? 'circle' : 'plain';
  if (list.every((look) => ICON_LOOKS.has(look))) return { shape: { kind: 'icon', iconShape }, formOf: () => 'whole' };
  return { shape: { kind: 'card', variant: 'icon-left', surface: 'none', iconShape }, formOf: partForm };
}

const boxForm = (look: CastLook): PlaceForm => (look === 'text' ? 'title' : look === 'container' ? 'container' : 'box');
const partForm = (look: CastLook): PlaceForm => (look === 'text' ? 'title' : ICON_LOOKS.has(look) ? 'icon' : 'whole');

/** Estimated advance of a card title's letters, in ems: the sans-serif bold the player draws it in. */
const GLYPHS: ReadonlyArray<{ pattern: RegExp; em: number }> = [
  { pattern: /[mwMW@%]/, em: 0.95 },
  { pattern: /[ilj .,:;'!|]/, em: 0.3 },
  { pattern: /[tfr()-]/, em: 0.42 },
  { pattern: /[A-Z&]/, em: 0.7 },
];
const GLYPH = 0.59;
/** Font size of a card's title at natural size. */
const TITLE_FONT = 33.28;
/** Room to spare, so a font that runs a little wider still fits. */
const TITLE_SLACK = 1.04;

/** Letters a card's title may have, and the width of a card: what its parts take beside the title, and its limits. */
const CARD_WIDTHS = {
  'icon-left': { letters: 25, beside: 168, min: 440, max: 690 },
  'icon-top': { letters: 23, beside: 48, min: 320, max: 530 },
} as const;
/** A one-row card without an icon. */
const NO_ICON_BESIDE = 56;

export type CardShape = Extract<ElementShape, { kind: 'card' }>;

/** The most letters a card's title may have when this one has more. */
export function letterLimit(shape: CardShape, label: string): number | undefined {
  const { letters } = CARD_WIDTHS[shape.variant];
  return [...label].length > letters ? letters : undefined;
}

/** The natural width a card needs to show its whole title. */
export function cardWidth(shape: CardShape, item: SpecItem): number {
  const { beside, min, max } = CARD_WIDTHS[shape.variant];
  const ems = [...item.label].reduce((sum, letter) => sum + (GLYPHS.find(({ pattern }) => pattern.test(letter))?.em ?? GLYPH), 0);
  const need = Math.ceil(ems * TITLE_FONT * TITLE_SLACK) + (shape.variant === 'icon-left' && !item.icon ? NO_ICON_BESIDE : beside);
  // Nothing is drawn behind such a card, so spare room would push it off centre.
  return isLoose(shape) ? Math.min(max, need) : Math.min(max, Math.max(min, need));
}

/** A one-row card with no surface: its width is its own, not shared with its peers. */
export const isLoose = (shape: CardShape): boolean => shape.variant === 'icon-left' && shape.surface === 'none';

const FALLBACK_ICON = 'lucide:circle';
/** A box with more children than this lays them out in a grid instead of a column. */
const BOX_COLUMN_MAX = 3;

export interface DrawnElement {
  id: string;
  item: SpecItem;
  shape: ElementShape;
  parentId?: string;
  /** Natural width of a card. */
  width?: number;
  /** How many children a group holds. */
  children: number;
}

/** The script elements that draw it: one, or a group and its title. */
export function scriptElements({ id, item, shape, parentId, width, children }: DrawnElement): ScriptElement[] {
  const { label, icon = FALLBACK_ICON } = item;
  const shared = { ...(item.tone ? { tone: item.tone } : {}), ...(parentId ? { parentId } : {}) };
  switch (shape.kind) {
    case 'group': {
      const titleId = `${id}-title`;
      const layout = children > BOX_COLUMN_MAX ? 'grid' : 'column';
      return [
        { id, content: { kind: 'group', titleId, layout }, ...shared },
        { id: titleId, parentId: id, content: { kind: 'text', text: label } },
      ];
    }
    case 'text':
      return [{ id, content: { kind: 'text', text: label, ...(shape.isTitle ? { style: 'title' as const } : {}) }, ...shared }];
    case 'icon':
      return [{ id, content: { kind: 'icon', icon, ...(shape.iconShape === 'circle' ? {} : { shape: shape.iconShape }) }, ...shared }];
    case 'card':
      return [{ id, content: cardContent(shape, item, width), ...shared }];
  }
}

function cardContent(shape: CardShape, { label, icon }: SpecItem, width: number | undefined) {
  const isTop = shape.variant === 'icon-top';
  const natural = CARD_WIDTHS[shape.variant].min;
  return {
    kind: 'card' as const,
    ...(icon || isTop ? { icon: icon ?? FALLBACK_ICON } : {}),
    title: label,
    ...(isTop ? { variant: 'icon-top' as const } : {}),
    ...(shape.surface === 'none' ? { surface: 'none' as const } : {}),
    ...(shape.iconShape === 'circle' ? {} : { iconShape: shape.iconShape }),
    ...(width !== undefined && width !== natural ? { width } : {}),
  };
}
