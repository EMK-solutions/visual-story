import { ROLE_FACTS } from '../areas/roles';
import { kindSpec } from '../kinds';
import { resolveWorldStates } from '../nesting';
import { estimateMeasurer, measureStyle, measuringFor, type Measuring, type TextMeasurer } from '../measure';
import { textKindOf, type LookWeight, type TextKind } from '../text-styles';
import type { Element, ElementState, Project, Snapshot } from '../types';

/**
 * Picture checks that the author's G1 marks asked for (C3 to C5, C7), as faults a model gets back:
 * text and icons too small on screen, a large empty part of the frame, a card that changes its
 * shape between neighbouring pictures. There is no count of words: a picture may show as many as it needs.
 * All sizes are as seen, through the snapshot's camera, in design pixels of the 1920 × 1080 frame.
 */
export const DESIGN_LIMITS = {
  /** Smallest box of a text as seen; its letters are about half of it. */
  textHeight: 80,
  /** Smallest box of a text as seen in an area whose role allows small text (a footer, D13): letters of about 29 px at 1080p. */
  smallTextHeight: 56,
  /** Smallest box of a label inside a panel (a text whose parent is a group) as seen: letters of about 29 px at 1080p. */
  panelTextHeight: 56,
  /** Smallest icon as seen. */
  iconSize: 96,
  /** Smallest icon of a panel in its compact look (F7) as seen: a mark beside its label, one row high. */
  compactIcon: 64,
  /** Smallest letters of a text inside a drawing as seen (its font size). */
  drawingFont: 36,
  /** Smallest number card as seen. */
  statHeight: 180,
  /** The seen things together should cover at least this share of the frame (their bounding box). A single card in the middle covers about 17%. */
  coverage: 0.12,
  /** This many seen icons of one kind (`unit-1`, `unit-2`, …) are units of an amount, and may be small. */
  units: 6,
  /** An empty band at one edge larger than this share of the frame, while the other edge is used. */
  emptyBand: 0.24,
  /** A card's width to height may change by this factor between neighbouring key pictures. */
  shapeChange: 1.3,
} as const;

interface Seen {
  element: Element;
  /** The box as seen on the frame. */
  box: { x: number; y: number; width: number; height: number };
}

const SEEN_OPACITY = 0.5;

/** The seen elements of a snapshot with their boxes on the frame. Strokes have no box. */
export function seenElements(project: Project, snapshot: Snapshot): Seen[] {
  const { frame, story } = project;
  const camera = snapshot.camera ?? { x: 0, y: 0, width: frame.designWidth, height: frame.designHeight };
  const scale = frame.designWidth / camera.width;
  const world: Record<string, ElementState> = resolveWorldStates(story.elements, snapshot.states);
  return story.elements.flatMap((element) => {
    const state = world[element.id];
    if (!state || state.opacity < SEEN_OPACITY || kindSpec(element.content.kind).isStroke) return [];
    return [{ element, box: { x: (state.x - camera.x) * scale, y: (state.y - camera.y) * scale, width: state.width * scale, height: state.height * scale } }];
  });
}

/** Font sizes of the words in a drawing; a text without one is drawn at 16. */
function drawingFonts(parts: ReadonlyArray<{ tag: string; attrs?: { fontSize?: number }; children?: ReadonlyArray<unknown> }>): number[] {
  return parts.flatMap((part) => [...(part.tag === 'text' ? [part.attrs?.fontSize ?? 16] : []), ...drawingFonts((part.children ?? []) as typeof parts)]);
}

const isBackdrop = ({ element, box }: Seen, frameArea: number): boolean => {
  const kind = element.content.kind;
  return (kind === 'plate' || kind === 'lane' || kind === 'shape' || kind === 'map') && box.width * box.height > frameArea * 0.5;
};

/** An id without its numbers, so `parcel-12` and `parcel-45` are one kind. */
const kindOf = (id: string): string => id.replace(/[-_ ]?\d+/g, '') || id;

/**
 * How much wider than its box as seen a one-line text may measure before the check calls it cut. A real measurer rounds
 * its line up to a whole pixel, at the height seen through the camera, while the layout rounded at the box's own height
 * and the camera then scaled the box: the two can differ by up to a pixel for a box sized exactly to the words. The estimate
 * does not round and grows in step with the box, so it gets no tolerance and reports exactly what it reported before.
 */
const CUT_TOLERANCE = 1;
const cutTolerance = (measurer: TextMeasurer): number => (measurer === estimateMeasurer ? 0 : CUT_TOLERANCE);

/** A caption is drawn in regular letters, narrower than the bold of the per-letter estimate: the caption's slack. */
const CAPTION_LETTERS = 0.94;

/**
 * The width a one-line text needs at the player's font size for its box height, by the measurer in the project's font.
 * The estimate measures letter by letter at the box's font (`font: 'box'`), as before the measurer.
 */
const neededWidth = (text: string, height: number, kind: TextKind, look: LookWeight | undefined, measuring: Measuring): number =>
  measuring.measurer.lineWidth(text, measureStyle(kind, measuring.font, { box: height, look }, { slack: kind === 'caption' ? CAPTION_LETTERS : 1, font: 'box' }));

/** A text placed in a panel (its parent is a group), so the panel's own label limit applies. */
const isPanelText = (element: Element, groupIds: ReadonlySet<string>): boolean => element.parentId !== undefined && groupIds.has(element.parentId);

/** The ids placed in the leaf areas of a snapshot whose role allows small text (D13). */
const smallTextIds = (snapshot: Snapshot): ReadonlySet<string> =>
  new Set((snapshot.areas ?? []).filter((area) => ROLE_FACTS[area.role].smallText).flatMap((area) => area.ids ?? []));

/** The panels of each picture (by snapshot id) that take the compact look (F7). */
export type CompactPanels = ReadonlyMap<string, ReadonlySet<string>>;

const NONE: ReadonlySet<string> = new Set();

function sizeFaults(name: string, seen: Seen[], measuring: Measuring, smallText: ReadonlySet<string> = NONE, compact: ReadonlySet<string> = NONE): string[] {
  const kinds = new Map<string, number>();
  for (const { element } of seen) kinds.set(kindOf(element.id), (kinds.get(kindOf(element.id)) ?? 0) + 1);
  const isUnit = (element: Element): boolean => element.content.kind === 'icon' && (kinds.get(kindOf(element.id)) ?? 0) >= DESIGN_LIMITS.units;
  const groupIds = new Set(seen.filter(({ element }) => element.content.kind === 'group').map(({ element }) => element.id));
  const small = { text: [] as Array<[string, number]>, footer: [] as Array<[string, number]>, panel: [] as Array<[string, number]>, icon: [] as Array<[string, number]>, cardIcon: [] as Array<[string, number]>, cut: [] as Array<[string, number]>, stat: [] as Array<[string, number]>, compactIcon: [] as Array<[string, number]> };
  for (const { element, box } of seen) {
    if (isUnit(element)) continue;
    const kind = element.content.kind;
    // A body's letters are 30 px at its resting box, whatever the box's height (TM P6.2b).
    if (element.content.kind === 'text' && element.parentId === undefined && element.content.style !== 'body') {
      const isSmall = smallText.has(element.id);
      if (box.height < (isSmall ? DESIGN_LIMITS.smallTextHeight : DESIGN_LIMITS.textHeight)) (isSmall ? small.footer : small.text).push([element.id, box.height]);
    }
    if (kind === 'text' && isPanelText(element, groupIds) && box.height < DESIGN_LIMITS.panelTextHeight) small.panel.push([element.id, box.height]);
    const isCompactIcon = element.parentId !== undefined && compact.has(element.parentId);
    if (kind === 'icon' && isCompactIcon) {
      const size = Math.min(box.width, box.height);
      if (size < DESIGN_LIMITS.compactIcon) small.compactIcon.push([element.parentId as string, size]);
    } else if (kind === 'icon' && Math.min(box.width, box.height) < DESIGN_LIMITS.iconSize) {
      const size = Math.min(box.width, box.height);
      // A plain icon on a panel or card is a mark beside its words (a bullet, a tick), not a picture.
      const isMark = element.parentId !== undefined && element.content.kind === 'icon' && element.content.shape === 'plain';
      if (element.parentId === undefined) small.icon.push([element.id, size]);
      else if (!isMark) small.cardIcon.push([element.parentId, size]);
    }
    if (element.content.kind === 'text' && element.content.lines !== 2 && element.content.style !== 'body') {
      const needed = neededWidth(element.content.text, box.height, textKindOf(element.content), element.look?.weight, measuring);
      if (needed > box.width + cutTolerance(measuring.measurer)) small.cut.push([element.id, needed]);
    }
    if (kind === 'stat' && box.height < DESIGN_LIMITS.statHeight) small.stat.push([element.id, box.height]);
    if (element.content.kind === 'drawing') {
      const fit = Math.min(box.width / element.content.width, box.height / element.content.height);
      const smallest = Math.min(...drawingFonts(element.content.parts));
      if (Number.isFinite(smallest) && smallest * fit < DESIGN_LIMITS.drawingFont) small.text.push([`${element.id}: its words`, smallest * fit * 2]);
    }
  }
  const list = (items: Array<[string, number]>): string => items.map(([id, size]) => `"${id}" (${Math.round(size)})`).join(', ');
  return [
    ...(small.text.length ? [`${name}: text too small to read: ${list(small.text)}. A text box must be at least ${DESIGN_LIMITS.textHeight} high as seen, camera included; its letters are about half of it.`] : []),
    ...(small.footer.length ? [`${name}: footer text too small to read: ${list(small.footer)}. A text box in a footer must be at least ${DESIGN_LIMITS.smallTextHeight} high as seen.`] : []),
    ...(small.panel.length ? [`${name}: labels in panels too small to read: ${list(small.panel)}. A text in a panel must be at least ${DESIGN_LIMITS.panelTextHeight} high as seen: make the panel or the area that arranges it larger.`] : []),
    ...(small.icon.length ? [`${name}: icons too small: ${list(small.icon)}. Make each at least ${DESIGN_LIMITS.iconSize} across as seen.`] : []),
    ...(small.cardIcon.length ? [`${name}: panels or cards too small for their icons: ${list(small.cardIcon)} (the icon's size as seen). Their icon grows with them: make each larger, or the area that arranges it, so its icon is at least ${DESIGN_LIMITS.iconSize} across.`] : []),
    ...(small.compactIcon.length ? [`${name}: compact panels too small for their icons: ${list(small.compactIcon)} (the icon's size as seen). Make the area that holds them larger, so each icon is at least ${DESIGN_LIMITS.compactIcon} across.`] : []),
    ...(small.cut.length ? [`${name}: text cut off with "…": ${list(small.cut)} (the width it needs at its height). Make its box that wide, lower its box, or say it in fewer words.`] : []),
    ...(small.stat.length ? [`${name}: numbers too small: ${list(small.stat)}. Make each at least ${DESIGN_LIMITS.statHeight} high as seen.`] : []),
  ];
}

function spaceFaults(name: string, seen: Seen[], width: number, height: number): string[] {
  const content = seen.filter((item) => !isBackdrop(item, width * height));
  if (content.length === 0) return [];
  const left = Math.max(0, Math.min(...content.map(({ box }) => box.x)));
  const top = Math.max(0, Math.min(...content.map(({ box }) => box.y)));
  const right = Math.min(width, Math.max(...content.map(({ box }) => box.x + box.width)));
  const bottom = Math.min(height, Math.max(...content.map(({ box }) => box.y + box.height)));
  const faults: string[] = [];
  const coverage = (Math.max(0, right - left) * Math.max(0, bottom - top)) / (width * height);
  if (coverage < DESIGN_LIMITS.coverage) faults.push(`${name}: what is seen covers only ${Math.round(coverage * 100)}% of the frame. Unless the emptiness is the point, make the leading thing larger or bring the camera closer.`);
  const below = (height - bottom) / height;
  const above = top / height;
  if (below > DESIGN_LIMITS.emptyBand && below > above * 2) faults.push(`${name}: the bottom ${Math.round(below * 100)}% of the frame is empty. Move things down or make them larger.`);
  if (above > DESIGN_LIMITS.emptyBand && above > below * 2) faults.push(`${name}: the top ${Math.round(above * 100)}% of the frame is empty.`);
  return faults;
}

/** G2: the backdrop of an area (D12), a plate that takes the area's shape, which may change between pictures. */
const AREA_BACKDROP = /--area(-\d+)?$/;
const isAreaBackdrop = (element: Element): boolean => element.content.kind === 'plate' && AREA_BACKDROP.test(element.id);

/** `compact`: panels compact in either picture, whose change of shape is the compact look's (F7). */
function shapeFaults(name: string, before: Seen[], now: Seen[], compact: ReadonlySet<string>): string[] {
  const earlier = new Map(before.map((item) => [item.element.id, item.box]));
  return now.flatMap(({ element, box }) => {
    const was = earlier.get(element.id);
    if (!was || !kindSpec(element.content.kind).isCard || isAreaBackdrop(element) || compact.has(element.id) || was.height <= 0 || box.height <= 0) return [];
    const change = box.width / box.height / (was.width / was.height);
    if (change <= DESIGN_LIMITS.shapeChange && change >= 1 / DESIGN_LIMITS.shapeChange) return [];
    return [`${name}: the card "${element.id}" changes its shape from the picture before (width to height ${(was.width / was.height).toFixed(2)} → ${(box.width / box.height).toFixed(2)}). Keep the shape of a panel or card between neighbouring pictures: what lies on it would be stretched. To show more of it, make it larger in the same shape, or bring in a second, larger panel.`];
  });
}

/**
 * The design faults of the key pictures, in story order of the snapshots. `compact`: the panels each picture draws
 * in the compact look (F7); their icons have a limit of their own, and going compact or back is no change of shape.
 * `measurer`: what measures the width a text needs, in the project's font (the estimate by default).
 */
export function designFaults(project: Project, compact: CompactPanels = new Map(), measurer: TextMeasurer = estimateMeasurer): string[] {
  const { frame } = project;
  const measuring = measuringFor(project.theme, measurer);
  const keys = project.story.snapshots.filter((snapshot) => (snapshot.kind ?? 'key') === 'key');
  let before: Seen[] = [];
  let compactBefore: ReadonlySet<string> = NONE;
  return keys.flatMap((snapshot) => {
    const name = `Picture "${snapshot.title || snapshot.id}"`;
    const seen = seenElements(project, snapshot);
    const compactNow = compact.get(snapshot.id) ?? NONE;
    const shapeExempt = new Set([...compactBefore, ...compactNow]);
    const faults = [...sizeFaults(name, seen, measuring, smallTextIds(snapshot), compactNow), ...spaceFaults(name, seen, frame.designWidth, frame.designHeight), ...shapeFaults(name, before, seen, shapeExempt)];
    before = seen;
    compactBefore = compactNow;
    return faults;
  });
}
