import type { SpecItem, SpecLayout, SpecLook } from '../storyboard-spec';
import type { IconShape } from '../types';
import type { ScriptElement } from './cards';
import { NUMBER_BEFORE_ICON, NUMBER_ROOM, TOP_CHIP, chipWidth, flagRoomFor } from './card-marks';
import { CAPTION_FONT } from './card-text';
import { splitLines } from './children';
import { STATUS_WORDS, statusChip } from './features/status';
import { lineEms } from './letters';
import type { PlaceForm } from './place-types';
import type { Fitted } from './spec-fit';
import { markIds, type MarkedItem } from './spec-marks';
import { isSpecial, specialFor, specialOf, type SpecialShape } from './spec-special';

/**
 * What an element of a storyboard is made of, from every look the spec asks it
 * for. Content is fixed for a whole story, so an element that is an icon now and a
 * card later is a card from the start, shown as its icon first.
 */

/**
 * A look as the cast resolves it. `icon-only`: the icon alone, on the backdrop its
 * other looks have (the side of a sidebar). `named`: whole, with the label next to
 * the icon (an icon that becomes a title). `list`: the label as text with its
 * sub-items as points under it.
 */
export type CastLook = SpecLook | 'icon-only' | 'named' | 'list';

/** One picture that shows the element in a look. */
export interface LookUse {
  look: CastLook;
  /** It stands in a list: a column, or the items of a sidebar. */
  isStacked: boolean;
  /** The layout whose body item it is there. Omitted: a title, a header, `main` or a sub-item. */
  layout?: SpecLayout;
  /** It is in the picture of a zoom into it. The camera decides its size there, so this says nothing about its type size. */
  isZoomed?: boolean;
  /** It stands in the body and has a caption, a status or a number there. */
  isMarked?: boolean;
}

/** The element a set of looks asks for. */
export type ElementShape =
  | { kind: 'group' }
  /** Drawn by its entry in `SPECIAL_CONTENT`. */
  | SpecialShape
  /** `isCard`: in some picture it, or a text beside it, has a caption, so it is a card of the variant `text`. Where there is none it looks the same as without. */
  | { kind: 'text'; isTitle: boolean; isCard?: true }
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
/** Looks that show what the element holds. */
export const HOLDER_LOOKS: ReadonlySet<CastLook> = new Set<CastLook>([...BOX_LOOKS, 'list']);
/** The icon without its label. */
export const ICON_LOOKS: ReadonlySet<CastLook> = new Set<CastLook>(['icon', 'icon-bare', 'icon-only']);
/** Looks that can't be drawn without an icon. */
export const NEEDS_ICON: ReadonlySet<CastLook> = new Set<CastLook>(['icon', 'icon-bare', 'icon-only', 'icon-top', 'icon-top-circle', 'icon-top-outline']);

/** One element that can show in all these looks, and the form that shows each, or a conflict when there is none. */
export function contentFor(uses: readonly LookUse[]): ContentResult {
  const special = specialFor(uses);
  if (special) return special.conflicts(uses) ? { conflict: true } : { shape: { kind: special.kind }, formOf: (look) => special.formOf?.(look) ?? 'whole' };
  const looks = new Set(uses.map((use) => use.look));
  const list = [...looks];
  if (list.some((look) => BOX_LOOKS.has(look))) {
    return list.every((look) => BOX_PARTNERS.has(look)) ? { shape: { kind: 'group' }, formOf: boxForm } : { conflict: true };
  }
  if (list.every((look) => look === 'text')) {
    const own = uses.filter((use) => !use.isZoomed);
    return { shape: { kind: 'text', isTitle: (own.length > 0 ? own : uses).every((use) => use.isStacked) }, formOf: () => 'whole' };
  }
  const cards = list.filter((look) => CARD_SHAPES[look]);
  // As text such a card shows its label alone, and its caption, status or number would be lost.
  if (cards.length > 1 || uses.some((use) => use.look === 'text' && use.isMarked)) return { conflict: true };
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

/** What an element of a shape looks like in a form. Content is fixed for the story, so a later key snapshot can turn a card into a box. */
export function drawnAs(shape: ElementShape, form: PlaceForm): string {
  if (isSpecial(shape)) return specialOf(shape)?.drawnAs(form) ?? shape.kind;
  if (form === 'title') return 'text';
  if (shape.kind === 'group') return 'box';
  if (shape.kind === 'text') return shape.isTitle ? 'text, large' : 'text';
  if (shape.kind === 'icon' || form === 'icon') return `icon ${shape.iconShape}`;
  return `${shape.surface === 'none' ? 'bare' : 'card'} ${shape.variant} ${shape.iconShape}`;
}

const boxForm = (look: CastLook): PlaceForm => (look === 'text' ? 'title' : look === 'container' ? 'container' : 'box');
const partForm = (look: CastLook): PlaceForm => (look === 'text' ? 'title' : ICON_LOOKS.has(look) ? 'icon' : 'whole');

/** Font size of a card's title at natural size. */
const TITLE_FONT = 33.28;
/** Room to spare, so a font that runs a little wider still fits. */
const LETTER_SLACK = 1.04;

/** Letters a card's title may have, and the width of a card: what its parts take beside the title, and its limits. */
const CARD_WIDTHS = {
  'icon-left': { letters: 25, beside: 168, min: 440, max: 690 },
  'icon-top': { letters: 23, beside: 48, min: 320, max: 530 },
} as const;
/** Width of the icon over a label. */
const ICON_TOP_ICON = 120;
/** A one-row card without an icon. */
const NO_ICON_BESIDE = 56;

export type CardShape = Extract<ElementShape, { kind: 'card' }>;

/** The most letters a card's title may have when this one has more. */
export function letterLimit(shape: CardShape, label: string): number | undefined {
  const { letters } = CARD_WIDTHS[shape.variant];
  return [...label].length > letters ? letters : undefined;
}

const titleWidth = (text: string): number => Math.ceil(lineEms(text) * TITLE_FONT * LETTER_SLACK);
/** Its letters are thinner than those the estimate is for, which is room enough to spare. */
const captionWidth = (text: string): number => Math.ceil(lineEms(text) * CAPTION_FONT);
/** The width of the chip of a status: shared with the peers, or its own. */
export const flagWidthOf = ({ status, flagWidth }: MarkedItem): number => (status === undefined ? 0 : (flagWidth ?? chipWidth(STATUS_WORDS[status])));

/**
 * What a card takes for the chip of its status and the badge of its number, besides the room for
 * its label: a one-row card has the chip at its right end, or under the words where it is narrow,
 * and the badge at its left. A card with the icon over its label has the chip under the words and
 * the badge at the icon.
 */
export const partsRoom = ({ variant }: CardShape, item: MarkedItem): number => (variant === 'icon-left' ? (item.status !== undefined && !item.isFlagUnder ? flagRoomFor(flagWidthOf(item)) : 0) + (item.number !== undefined ? NUMBER_ROOM : 0) : 0);

/** What a card's parts take beside the title. */
const besideOf = (shape: CardShape, item: MarkedItem): number => (shape.variant === 'icon-left' && !item.icon ? NO_ICON_BESIDE : CARD_WIDTHS[shape.variant].beside) + partsRoom(shape, item);

/** A card with its chip under the words is at least as wide as the chip with the margin of its label. */
const chipNeed = (shape: CardShape, item: MarkedItem): number => (item.status === undefined ? 0 : shape.variant === 'icon-top' ? Math.ceil(flagWidthOf(item) * TOP_CHIP) + CARD_WIDTHS['icon-top'].beside : item.isFlagUnder ? flagWidthOf(item) + besideOf(shape, item) : 0);

/** An `icon-top` card with a badge has room for it beside its icon, and as much on the other side. */
const badgeNeed = ({ variant }: CardShape, item: MarkedItem): number => (variant === 'icon-top' && item.number !== undefined ? ICON_TOP_ICON + NUMBER_BEFORE_ICON * 2 : 0);

/** The natural width a card needs for its title on one line, or shared out over two. */
export const labelNeed = (shape: CardShape, item: MarkedItem, lines: 1 | 2): number => Math.max(...(lines === 1 ? [item.label] : splitLines(item.label, titleWidth)).map(titleWidth)) + besideOf(shape, item);

const captionNeed = (shape: CardShape, item: MarkedItem): number => (item.caption === undefined ? 0 : Math.max(...(item.captionLines ? splitLines(item.caption, captionWidth) : [item.caption]).map(captionWidth)) + besideOf(shape, item));

/** The same for all its words: a caption has one line, unless it says two (`captionLines`). */
export const cardNeed = (shape: CardShape, item: MarkedItem, lines: 1 | 2): number => Math.max(labelNeed(shape, item, lines), captionNeed(shape, item), chipNeed(shape, item), badgeNeed(shape, item));

/** The natural width of a card that has no cell to fill: its whole title on one line, within the limits, and its whole caption. */
export function cardWidth(shape: CardShape, item: MarkedItem): number {
  const { min, max } = CARD_WIDTHS[shape.variant];
  // The chip of a status is no reason for a label to be set tighter.
  const need = Math.max(Math.min(max + partsRoom(shape, item), labelNeed(shape, item, 1)), captionNeed(shape, item), chipNeed(shape, item), badgeNeed(shape, item));
  // Nothing is drawn behind such a card, so spare room would push it off centre.
  return isLoose(shape) ? need : Math.max(min, need);
}

/** A one-row card with no surface: its width is its own, not shared with its peers. */
export const isLoose = (shape: CardShape): boolean => shape.variant === 'icon-left' && shape.surface === 'none';

const FALLBACK_ICON = 'lucide:circle';

export interface DrawnElement {
  id: string;
  item: MarkedItem;
  shape: ElementShape;
  parentId?: string;
  /** The shape that fits its pictures. */
  fit: Fitted;
  /** A later picture gives it another shape: it is then laid out anew, as scaling would bend its corners. */
  changesShape?: boolean;
}

/** The script elements that draw it: one, a group and its title, or what its special content says. */
export function scriptElements(drawn: DrawnElement): ScriptElement[] {
  const { id, item, shape, parentId, fit, changesShape } = drawn;
  const { label, icon = FALLBACK_ICON } = item;
  const shared = { ...(item.tone ? { tone: item.tone } : {}), ...(parentId ? { parentId } : {}) };
  switch (shape.kind) {
    case 'group': {
      const titleId = `${id}-title`;
      const iconId = `${id}-icon`;
      const { width, height, layout = 'column' } = fit;
      const sized = { ...(width !== undefined ? { width } : {}), ...(height !== undefined ? { height } : {}) };
      return [
        { id, content: { kind: 'group', titleId, layout, ...(item.icon ? { iconId } : {}), ...sized }, ...shared },
        ...(item.icon ? [{ id: iconId, parentId: id, content: { kind: 'icon' as const, icon }, ...(item.tone ? { tone: item.tone } : {}) }] : []),
        { id: titleId, parentId: id, content: { kind: 'text', text: label, ...linesOf(fit) } },
      ];
    }
    case 'text': {
      if (shape.isCard) return textCard(drawn, shape.isTitle);
      return [{ id, content: { kind: 'text', text: label, ...(shape.isTitle ? { style: 'title' as const } : {}), ...linesOf(fit) }, ...shared }];
    }
    case 'icon':
      return [{ id, content: { kind: 'icon', icon, ...(shape.iconShape === 'circle' ? {} : { shape: shape.iconShape }) }, ...shared }];
    case 'card':
      return [{ id, content: cardContent(shape, item, fit), ...(changesShape ? { fit: 'reflow' as const } : {}), ...shared }];
    default:
      return specialOf(shape)?.elements(drawn) ?? [];
  }
}

/** Words without a card that have a caption, or stand beside some that do. The label keeps the colour a loose text has. */
function textCard({ id, item: written, parentId, fit, changesShape }: DrawnElement, isTitle: boolean): ScriptElement[] {
  const item = written as MarkedItem;
  const titleId = `${id}-title`;
  const tone = item.tone ? { tone: item.tone } : {};
  const captions = item.caption === undefined ? [] : markIds(id, { caption: item.caption }).map((captionId): ScriptElement => ({ id: captionId, parentId: id, content: { kind: 'text', text: item.caption ?? '', style: 'caption', ...(fit.captionLines ? { lines: fit.captionLines } : {}) } }));
  const flag = item.status === undefined ? undefined : statusPart(id, item);
  const badge = numberPart(id, item);
  return [
    {
      id,
      content: {
        kind: 'card', variant: 'text', ...oneLineOf(fit), titleId, ...(captions[0] ? { captionId: captions[0].id } : {}), ...(flag ? { flagId: flag.id, flagWidth: flagWidthOf({ ...item, ...fit }) } : {}), ...(badge ? { numberId: badge.id } : {}), surface: 'none', align: fit.isCentred ? 'center' : 'left',
        ...(fit.width !== undefined ? { width: fit.width } : {}),
        ...(fit.height !== undefined ? { height: fit.height } : {}),
      },
      ...(changesShape ? { fit: 'reflow' as const } : {}),
      ...tone,
      ...(parentId ? { parentId } : {}),
    },
    { id: titleId, parentId: id, content: { kind: 'text', text: item.label, ...(isTitle ? { style: 'title' as const } : {}), ...linesOf(fit) }, ...tone },
    ...captions,
    ...(flag ? [flag] : []),
    ...(badge ? [badge] : []),
  ];
}

/** The chip of a status, as a part of the card `id`. It is sized by its box. */
function statusPart(id: string, { status, tone }: SpecItem): ScriptElement | undefined {
  if (status === undefined) return undefined;
  const { text, icon, tone: chipTone } = statusChip(status, tone);
  const [flagId] = markIds(id, { status });
  return { id: flagId as string, parentId: id, content: { kind: 'chip', text, icon, sizedBy: 'box' }, tone: chipTone };
}

/** The badge of a number, as a part of the card `id`. It is sized by its box. */
function numberPart(id: string, { number }: MarkedItem): ScriptElement | undefined {
  if (number === undefined) return undefined;
  const [numberId] = markIds(id, { number });
  return { id: numberId as string, parentId: id, content: { kind: 'chip', text: String(number), sizedBy: 'box' }, tone: 'primary' };
}

/** Said only where another picture gives the caption two lines. */
const oneLineOf = ({ captionLines, isCaptionOneLine }: Fitted): { isCaptionOneLine?: true } => (captionLines && isCaptionOneLine ? { isCaptionOneLine } : {});

const linesOf = ({ lines }: Fitted): { lines?: 2 } => (lines ? { lines } : {});

function cardContent(shape: CardShape, item: MarkedItem, fit: Fitted) {
  const { label, icon, caption, status, number } = item;
  const { width, height, lines, isCentred } = fit;
  const isTop = shape.variant === 'icon-top';
  const natural = CARD_WIDTHS[shape.variant].min;
  return {
    kind: 'card' as const,
    ...(icon || isTop ? { icon: icon ?? FALLBACK_ICON } : {}),
    title: label,
    ...(caption !== undefined ? { caption, ...(fit.captionLines ? { captionLines: fit.captionLines, ...oneLineOf(fit) } : {}) } : {}),
    ...(status !== undefined ? { flag: statusChip(status, item.tone), flagWidth: flagWidthOf({ ...item, ...fit }), ...(fit.isFlagUnder ? { isFlagUnder: fit.isFlagUnder } : {}) } : {}),
    ...(number !== undefined ? { number } : {}),
    ...(isTop ? { variant: 'icon-top' as const } : {}),
    ...(shape.surface === 'none' ? { surface: 'none' as const } : {}),
    ...(shape.iconShape === 'circle' ? {} : { iconShape: shape.iconShape }),
    ...(isCentred ? { align: 'center' as const } : {}),
    ...(width !== undefined && width !== natural ? { width } : {}),
    ...(height !== undefined && (caption !== undefined || height !== (icon ? 140 : 120)) ? { height } : {}),
    ...(lines ? { titleLines: lines } : {}),
  };
}
