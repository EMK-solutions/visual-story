import type { Element } from '../types';
import type { Box, Size } from '../verbs/arrange';
import { ESTIMATE_MEASURING, measureStyle, type Measuring } from '../measure';
import { textKindOf } from '../text-styles';
import type { KnownSizes } from '../free/arrange';
import { ROLE_FACTS } from './roles';
import type { AreaRole } from './types';

/**
 * The compact look (F7): a panel in a `nav` or `aside` that came from a leaf of another role, or a pinned
 * panel, is redrawn as its first icon and its first text in a row, one row high, as wide as its words need.
 * Its other children are hidden. Its label is measured by the measurer (the estimate by default) as the words alone
 * (rule `{ slack: 1 }`), and the panel then gives it 8% room (`TEXT_ROOM`), with any measurer,
 * so the label is never cut. The estimate measures it at the font of its 66-high box whatever its kind (`font: 'box'`,
 * a `body` too), as before the measurer; a real measurer gets its own style. Under the estimate the width is the one it
 * gave before (letters × font × 1.08).
 */

/** Design pixels: the height of a compact panel. */
export const COMPACT_HEIGHT = 110;

/** The compact geometry, design pixels. */
const PAD = 16;
const ICON = { x: PAD, y: PAD, side: 78 };
const TEXT = { y: 22, height: 66, afterIcon: 110 };
/** Room the panel gives its label beside the measured words, with every measurer, so the label is never cut. */
const TEXT_ROOM = 1.08;

const childrenOf = (panel: Element, elements: readonly Element[]): Element[] => elements.filter((element) => element.parentId === panel.id);

/** A panel's children in the compact look: its first icon and its first text, shown; the rest, hidden. Null when it has no text child, or its first text is written in two lines. */
function compactParts(panel: Element, elements: readonly Element[]): { icon?: Element; text: Element & { content: { kind: 'text' } }; hidden: string[] } | null {
  const children = childrenOf(panel, elements);
  const icon = children.find((child) => child.content.kind === 'icon');
  const text = children.find((child) => child.content.kind === 'text');
  if (text === undefined || text.content.kind !== 'text' || text.content.lines === 2) return null;
  const hidden = children.filter((child) => child !== icon && child !== text).map((child) => child.id);
  return { ...(icon === undefined ? {} : { icon }), text: text as Element & { content: { kind: 'text' } }, hidden };
}

/** The places of the icon and the text of a compact row `size` large whose height is `k` × 110, as shares of it; the text `textWidth` wide in design pixels × `k`. */
function rowPlaces(parts: { icon?: Element; text: Element }, size: Size, k: number, textWidth: number): Map<string, Box> {
  const share = (box: Box): Box => ({ x: (box.x * k) / size.width, y: (box.y * k) / size.height, width: (box.width * k) / size.width, height: (box.height * k) / size.height });
  const textX = parts.icon === undefined ? PAD : TEXT.afterIcon;
  const places = new Map<string, Box>([[parts.text.id, share({ x: textX, y: TEXT.y, width: textWidth, height: TEXT.height })]]);
  if (parts.icon !== undefined) places.set(parts.icon.id, share({ x: ICON.x, y: ICON.y, width: ICON.side, height: ICON.side }));
  return places;
}

/**
 * The size of a panel in its compact look, design pixels, and its children's boxes as shares of it; null when it has no
 * text child, or when its first text is written in two lines (one row cannot hold it: the panel keeps its own look).
 */
export function compactSize(panel: Element, elements: readonly Element[], measuring: Measuring = ESTIMATE_MEASURING): { size: Size; places: Map<string, Box>; hidden: string[] } | null {
  const parts = compactParts(panel, elements);
  if (parts === null) return null;
  const { text } = parts;
  const textX = parts.icon === undefined ? PAD : TEXT.afterIcon;
  const style = measureStyle(textKindOf(text.content), measuring.font, { box: TEXT.height, look: text.look?.weight }, { slack: 1, font: 'box' });
  const textWidth = measuring.measurer.lineWidth(text.content.text, style) * TEXT_ROOM;
  const size = { width: textX + textWidth + PAD, height: COMPACT_HEIGHT };
  return { size, places: rowPlaces(parts, size, 1, textWidth), hidden: parts.hidden };
}

/**
 * The places of a compact panel's children in a box its cell made smaller than its compact size (TM P8.9, D8), as shares
 * of it: the row is the box's height (`k` = height / 110); the icon 78 × k square at 16 × k; the first text from 110 × k
 * (16 × k without an icon) to the right edge less 16 × k, 22 × k from the top and 66 × k high. A long text is then drawn
 * smaller, and cut. Null as `compactSize`.
 */
export function compactPlacesIn(panel: Element, elements: readonly Element[], box: Size): { places: Map<string, Box>; hidden: string[] } | null {
  const parts = compactParts(panel, elements);
  if (parts === null || box.width <= 0 || box.height <= 0) return null;
  const k = box.height / COMPACT_HEIGHT;
  const textX = parts.icon === undefined ? PAD : TEXT.afterIcon;
  const textWidth = Math.max(0, box.width / k - textX - PAD);
  return { places: rowPlaces(parts, box, k, textWidth), hidden: parts.hidden };
}

/** The last role each id was placed in along the chain, and whether it was compact there. */
export type CompactHistory = ReadonlyMap<string, { role: AreaRole; isCompact: boolean }>;

/**
 * F7: the ids of the picture that take the compact look. A panel (`sizes.has(id)`) is compact when it is pinned; when
 * its leaf's role has `compactLook` and it came from a role without it, or was compact there; and while it stays in a
 * leaf of the role it was compact in (a pin to a footer, kept there by D8).
 */
export function compactIds(
  leafOf: ReadonlyMap<string, string>,
  roleOf: (leaf: string) => AreaRole,
  history: CompactHistory | undefined,
  pinned: ReadonlySet<string>,
  sizes: KnownSizes,
): Set<string> {
  const compact = new Set([...pinned].filter((id) => sizes.has(id)));
  for (const [id, leaf] of leafOf) {
    if (!sizes.has(id)) continue;
    const role = roleOf(leaf);
    const was = history?.get(id);
    if (was === undefined) continue;
    const isMovedIn = ROLE_FACTS[role].compactLook && (!ROLE_FACTS[was.role].compactLook || was.isCompact);
    const stays = was.isCompact && was.role === role;
    if (isMovedIn || stays) compact.add(id);
  }
  return compact;
}

/**
 * The places of the children of compact panels, and the children they hide. `capped`: the boxes of the compact panels
 * their cell made smaller than their compact size (D8); their children take `compactPlacesIn` those boxes.
 */
export function compactChildren(compact: ReadonlySet<string>, elements: readonly Element[], measuring: Measuring = ESTIMATE_MEASURING, capped: ReadonlyMap<string, Size> = new Map()): { places: Map<string, Box>; hidden: Set<string> } {
  const places = new Map<string, Box>();
  const hidden = new Set<string>();
  for (const panel of elements.filter((element) => compact.has(element.id))) {
    const box = capped.get(panel.id);
    const look = box === undefined ? compactSize(panel, elements, measuring) : compactPlacesIn(panel, elements, box);
    if (look === null) continue;
    for (const [id, box] of look.places) places.set(id, box);
    for (const id of look.hidden) hidden.add(id);
  }
  return { places, hidden };
}
