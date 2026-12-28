import { ROLE_FACTS } from '../areas/roles';
import { COMPACT_HEIGHT } from '../areas/compact';
import { drawingContrast } from '../drawing-contrast';
import { kindSpec } from '../kinds';
import { resolveWorldStates } from '../nesting';
import { estimateMeasurer, measuringFor, type Measuring, type TextMeasurer } from '../measure';
import { cutTolerance, oneLineNeed } from '../text-lines';
import { readableHeight, textKindOf } from '../text-styles';
import { isSpeakerOnly } from '../staging/types';
import { outputBox } from '../staging/boxes';
import { keepClearIn } from '../staging/speaker';
import { isSameSize, viewOf } from '../staging/viewport';
import { DEMO_FRAME, type Element, type ElementState, type Project, type Snapshot, type ViewBox } from '../types';
import { NO_ROOM, readRoom, type PanelRoom, type StoredRoom } from './panel-room';
import { growingTypes } from './panel-types';

/**
 * Picture checks that the author's G1 marks asked for (C3 to C5, C7), as faults a model gets back:
 * text and icons too small on screen, a large empty part of the frame, a card that changes its
 * shape between neighbouring pictures. There is no count of words: a picture may show as many as it needs.
 * All sizes are as seen, through the snapshot's camera, in design pixels of the picture's viewport (1920 × 1080 for a story of
 * `content` pictures); a picture that the speaker fills is not judged.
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
  /** The box as seen, in pixels from the top left of the viewport. */
  box: { x: number; y: number; width: number; height: number };
}

const SEEN_OPACITY = 0.5;

/** The seen elements of a snapshot with their boxes in its viewport. Strokes have no box. */
export function seenElements(project: Project, snapshot: Snapshot): Seen[] {
  const { story } = project;
  const { viewport, camera } = viewOf(project, snapshot);
  const scale = viewport.width / camera.width;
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

/** A text placed in a panel or a card (its parent is a group, or any panel of the answer, light ones included: N12), so the panel's own label limit applies. */
const isPanelText = (element: Element, groupIds: ReadonlySet<string>, panels: ReadonlySet<string>): boolean => element.parentId !== undefined && (groupIds.has(element.parentId) || panels.has(element.parentId));

/** The ids placed in the leaf areas of a snapshot whose role allows small text (D13). */
const smallTextIds = (snapshot: Snapshot): ReadonlySet<string> =>
  new Set((snapshot.areas ?? []).filter((area) => ROLE_FACTS[area.role].smallText).flatMap((area) => area.ids ?? []));

/** The panels of each picture (by snapshot id) that take the compact look (F7). */
export type CompactPanels = ReadonlyMap<string, ReadonlySet<string>>;

/** The panels of each picture (by snapshot id) that could still grow on each axis in their cell (TM P8.fix, B2). */
export type PanelRooms = ReadonlyMap<string, PanelRoom>;

/** `ExpandedScene.room` as the checks read it. */
export const panelRooms = (room: Readonly<Record<string, StoredRoom>>): PanelRooms => new Map(Object.entries(room).map(([id, each]) => [id, readRoom(each)]));

const NONE: ReadonlySet<string> = new Set();

/** Float error a seen height may carry (a floor box seen through a camera 1280 wide comes out 79.99999999999999), TM P6.fix. */
const SEEN_EPSILON = 1e-6;

/** Whether a seen `height` is below `limit`, float error allowed. */
const isBelow = (height: number, limit: number): boolean => height < limit - SEEN_EPSILON;

/** The ids a picture's size check found too small or cut, each with its size as seen (or the width it needs). */
interface SmallItems {
  text: Array<[string, number]>;
  footer: Array<[string, number]>;
  panel: Array<[string, number]>;
  icon: Array<[string, number]>;
  cardIcon: Array<[string, number]>;
  compactIcon: Array<[string, number]>;
  cut: Array<[string, number]>;
  stat: Array<[string, number]>;
  /**
   * Whether a cut text lies on no panel (`cutOutsidePanel`); on a panel not drawn small that could still grow wider in its
   * cell (`hug`); on one that cannot, whose box keeps the shape of its units or less (`cutInFullPanel`) or is wider for its
   * height (`cutInWideCell`); on one a diagram places; on one placed by its own box; on a panel drawn small (the advice of
   * each, TM P8.10, P8.fix B2, P8.fix2, P8.fix3).
   */
  cutOutsidePanel: boolean;
  cutInPanel: boolean;
  cutInFullPanel: boolean;
  cutInWideCell: boolean;
  cutInDiagram: boolean;
  cutInOwnBox: boolean;
  cutInCompact: boolean;
}

/** How to give a panel more room: the advice of the panel faults (TM P8.10, D9). */
const LARGER_CELL = 'a larger cell (a larger area, fewer panels beside it, a closer camera)';

/**
 * The cut fault's advice (D9, B2, P8.fix2, P8.fix3): for a text on no panel; for a text on a panel narrower than its cell
 * that does not grow on width (`hug` or a type that grows for its label lets it); on a panel that cannot grow wider there;
 * on a panel a diagram places; and for the first text of a panel drawn small. A text on a panel gets only its panel's
 * sentence: its box is in the panel's units, not in the width the fault names. A label's letters follow its box, which
 * follows its panel: a larger cell or box of the same shape scales the width it needs and its room together. Only a panel
 * whose width follows its cell (its box is wider for its height than its units) gains room from a wider cell; a panel
 * placed by its own box, from a box wider for its height. A diagram computes its items' boxes in their own shape.
 */
const CUT_OUTSIDE_PANEL = ' Make its box that wide, lower its box, or say it in fewer words.';
const CUT_IN_PANEL = ` On a panel, the text's box is in the panel's units: widen it or lower it there, give the panel "sizing": { "width": "hug" } (or the type ${growingTypes('width')}) to let it grow to fit, up to its cell, or say it in fewer words.`;
const CUT_IN_FULL_PANEL = " Its panel cannot grow wider in its place, and a larger cell of the same shape scales its letters with it: in the panel's units, lower the text's box or widen it, or say it in fewer words.";
const CUT_IN_WIDE_CELL = " Its panel cannot grow wider in its place, and a larger cell of the same shape scales its letters with it: in the panel's units, lower the text's box or widen it, give the panel a wider cell of the same height (its width follows its cell), or say it in fewer words.";
const CUT_IN_DIAGRAM = " Its panel is placed by its diagram, which sets its box in the shape of its units: in the panel's units, lower the text's box or widen it, or say it in fewer words.";
const CUT_IN_OWN_BOX = " Its panel is placed by its own box, and a larger box scales its letters with it: in the panel's units, lower the text's box or widen it, give the panel a box wider for its height, or say it in fewer words.";
const CUT_IN_COMPACT = ' A panel drawn small is one row in its area: shorten its first text to 1–3 words, or give the area more room.';

/** A picture as wide as this has the advice of the faults as it always was; a narrower one gets one more sentence (RS P4.5). */
const WIDE_PICTURE = DEMO_FRAME.designWidth;
/** A picture this many times as high as wide is a tall one: what is empty in it is filled from top to bottom. */
const TALL_PICTURE = 1.5;

const narrowAdvice = ({ width }: ViewBox): string => (width < WIDE_PICTURE ? ` This picture is only ${width} wide: stand fewer panels side by side, or one under another.` : '');
const TALL_ADVICE = ' In a tall picture, stand things one under another and give each a row of its own; a flow or a timeline goes down with "direction": "down".';
/** For a picture whose diagram goes down already: more than its direction must fill the height. */
const TALL_DOWN_ADVICE = ' Its diagram goes down already: write it with "size": "large", and if that is not enough, put a picture above it.';
const tallAdvice = ({ width, height }: ViewBox, isDown: boolean): string => (width < WIDE_PICTURE && height > TALL_PICTURE * width ? (isDown ? TALL_DOWN_ADVICE : TALL_ADVICE) : '');

/** Whether numbers are the same but for float error. */
const isOneLine = (centres: readonly number[]): boolean => centres.length > 1 && Math.max(...centres) - Math.min(...centres) < 1;

/** Whether the panels a diagram places stand one under another: their centres share one line down. */
const goesDown = (seen: readonly Seen[], { diagram }: PanelRoom): boolean => isOneLine(seen.filter(({ element }) => diagram.has(element.id)).map(({ box }) => box.x + box.width / 2));

/** A diagram across this much of the room beside a speaker fills it: only taller cards fill the height. */
const ACROSS = 0.8;
const TALLER_CARDS = ' Its diagram goes across already: make its cards taller, 480 × 570 for two, 340 × 570 for three or 280 × 540 for four.';

/** The advice for a flow or a timeline of two cards, or one that fills the width beside a speaker over the picture, else ''. */
function acrossAdvice(seen: readonly Seen[], { diagram }: PanelRoom, { width }: ViewBox, keepClear: readonly ViewBox[]): string {
  const boxes = seen.filter(({ element }) => diagram.has(element.id)).map(({ box }) => box);
  if (keepClear.length === 0 || !isOneLine(boxes.map((box) => box.y + box.height / 2))) return '';
  const span = Math.max(...boxes.map((box) => box.x + box.width)) - Math.min(...boxes.map((box) => box.x));
  const beside = Math.max(...keepClear.map((kept) => Math.max(kept.x, width - kept.x - kept.width)));
  return boxes.length === 2 || span >= beside * ACROSS ? TALLER_CARDS : '';
}

/** What a picture's size check knows of its panels: those drawn small, every panel, and their room in this picture (B2). */
interface PicturePanels {
  compact: ReadonlySet<string>;
  panels: ReadonlySet<string>;
  room: PanelRoom;
}

function sizeFaults(name: string, seen: Seen[], measuring: Measuring, smallText: ReadonlySet<string>, panelsHere: PicturePanels, viewport: ViewBox): string[] {
  const { compact, panels } = panelsHere;
  const kinds = new Map<string, number>();
  for (const { element } of seen) kinds.set(kindOf(element.id), (kinds.get(kindOf(element.id)) ?? 0) + 1);
  const isUnit = (element: Element): boolean => element.content.kind === 'icon' && (kinds.get(kindOf(element.id)) ?? 0) >= DESIGN_LIMITS.units;
  const groupIds = new Set(seen.filter(({ element }) => element.content.kind === 'group').map(({ element }) => element.id));
  const small: SmallItems = { text: [], footer: [], panel: [], icon: [], cardIcon: [], compactIcon: [], cut: [], stat: [], cutOutsidePanel: false, cutInPanel: false, cutInFullPanel: false, cutInWideCell: false, cutInDiagram: false, cutInOwnBox: false, cutInCompact: false };
  for (const { element, box } of seen) {
    if (isUnit(element)) continue;
    const kind = element.content.kind;
    // A body's letters are 30 px at its resting box, whatever the box's height (TM P6.2b).
    if (element.content.kind === 'text' && element.parentId === undefined && element.content.style !== 'body') {
      const isSmall = smallText.has(element.id);
      const readable = readableHeight(element.content, box.height);
      if (isBelow(readable, isSmall ? DESIGN_LIMITS.smallTextHeight : DESIGN_LIMITS.textHeight)) (isSmall ? small.footer : small.text).push([element.id, readable]);
    }
    if (kind === 'text' && isPanelText(element, groupIds, panels) && isBelow(readableHeight(element.content, box.height), DESIGN_LIMITS.panelTextHeight)) small.panel.push([element.id, readableHeight(element.content, box.height)]);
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
      // The width it needs at its box height (`oneLineNeed`); a real measurer may exceed the box by `cutTolerance` (P4.fix).
      const needed = oneLineNeed(measuring, element.content.text, box.height, textKindOf(element.content), element.look?.weight);
      if (needed > box.width + cutTolerance(measuring.measurer)) noteCut(small, element, needed, panelsHere);
    }
    if (kind === 'stat' && box.height < DESIGN_LIMITS.statHeight) small.stat.push([element.id, box.height]);
    if (element.content.kind === 'drawing') {
      const fit = Math.min(box.width / element.content.width, box.height / element.content.height);
      const smallest = Math.min(...drawingFonts(element.content.parts));
      if (Number.isFinite(smallest) && smallest * fit < DESIGN_LIMITS.drawingFont) small.text.push([`${element.id}: its words`, smallest * fit * 2]);
    }
  }
  return sizeLines(name, small, viewport);
}

/** A cut text, and whether it lies on a panel drawn small, on a panel that could grow wider, or on one that cannot (and why). */
function noteCut(small: SmallItems, element: Element, needed: number, { compact, panels, room }: PicturePanels): void {
  small.cut.push([element.id, needed]);
  const parent = element.parentId;
  if (parent === undefined || !panels.has(parent)) small.cutOutsidePanel = true;
  else if (compact.has(parent)) small.cutInCompact = true;
  else if (room.width.has(parent)) small.cutInPanel = true;
  else if (room.diagram.has(parent)) small.cutInDiagram = true;
  else if (!room.cell.has(parent)) small.cutInOwnBox = true;
  else if (room.wide.has(parent)) small.cutInWideCell = true;
  else small.cutInFullPanel = true;
}

/** The size faults of one picture, one line per kind, with the advice that says how (TM P8.10, D9). */
function sizeLines(name: string, small: SmallItems, viewport: ViewBox): string[] {
  const narrow = narrowAdvice(viewport);
  const list = (items: Array<[string, number]>): string => items.map(([id, size]) => `"${id}" (${Math.round(size)})`).join(', ');
  const cutAdvice = [[small.cutOutsidePanel, CUT_OUTSIDE_PANEL], [small.cutInPanel, CUT_IN_PANEL], [small.cutInFullPanel, CUT_IN_FULL_PANEL], [small.cutInWideCell, CUT_IN_WIDE_CELL], [small.cutInDiagram, CUT_IN_DIAGRAM], [small.cutInOwnBox, CUT_IN_OWN_BOX], [small.cutInCompact, CUT_IN_COMPACT]].map(([is, text]) => (is ? text : '')).join('');
  return [
    ...(small.text.length ? [`${name}: text too small to read: ${list(small.text)}. A text box must be at least ${DESIGN_LIMITS.textHeight} high as seen, camera included; its letters are about half of it.`] : []),
    ...(small.footer.length ? [`${name}: footer text too small to read: ${list(small.footer)}. A text box in a footer must be at least ${DESIGN_LIMITS.smallTextHeight} high as seen.`] : []),
    ...(small.panel.length ? [`${name}: labels in panels too small to read: ${list(small.panel)}. A text in a panel must be at least ${DESIGN_LIMITS.panelTextHeight} high as seen. A panel's "width" and "height" are its units, not its size on screen: give it ${LARGER_CELL}, or give the text a taller box in the panel's units.${narrow}`] : []),
    ...(small.icon.length ? [`${name}: icons too small: ${list(small.icon)}. Make each at least ${DESIGN_LIMITS.iconSize} across as seen.`] : []),
    ...(small.cardIcon.length ? [`${name}: panels or cards too small for their icons: ${list(small.cardIcon)} (the icon's size as seen). Their icon grows with them: give each ${LARGER_CELL}, or the icon a larger box in the panel's units, so it is at least ${DESIGN_LIMITS.iconSize} across.${narrow}`] : []),
    ...(small.compactIcon.length ? [`${name}: panels drawn small too small for their icons: ${list(small.compactIcon)} (the icon's size as seen). A panel drawn small is one row, ${COMPACT_HEIGHT} high, in its area: give the area more room (taller or wider, fewer panels in it), so each icon is at least ${DESIGN_LIMITS.compactIcon} across.`] : []),
    ...(small.cut.length ? [`${name}: text cut off with "…": ${list(small.cut)} (the width it needs at its height).${cutAdvice}`] : []),
    ...(small.stat.length ? [`${name}: numbers too small: ${list(small.stat)}. Make each at least ${DESIGN_LIMITS.statHeight} high as seen.`] : []),
  ];
}

/** The area of `box` that lies in the places to keep clear, which never overlap each other. */
const areaWithin = (box: Seen['box'], keepClear: readonly ViewBox[]): number =>
  keepClear.reduce((sum, kept) => sum + Math.max(0, Math.min(box.x + box.width, kept.x + kept.width) - Math.max(box.x, kept.x)) * Math.max(0, Math.min(box.y + box.height, kept.y + kept.height) - Math.max(box.y, kept.y)), 0);

/** Under this share of the picture's width beside the speaker, nothing needs to stand there: the picture ends above them. */
const ROOM_BESIDE = 0.6;

/** A fault about an empty band at the top or the bottom of a picture (`spaceFaults`). */
const EMPTY_BAND = /^Picture ".*": the (?:top|bottom) \d+% of .* is empty|^Picture ".*": \d+% of .* above the speaker is empty/;

/** Whether a fault is a matter of taste: it goes to the model along with other faults, and never costs an answer of its own (ADR-026). */
export const isSpaceAdvice = (fault: string): boolean => EMPTY_BAND.test(fault);

/** How far down a picture has to be filled: to its end, or to the top of a speaker who leaves too little room beside them. */
const floorOf = ({ width, height }: ViewBox, keepClear: readonly ViewBox[]): number =>
  Math.min(height, ...keepClear.filter((kept) => Math.max(kept.x, width - kept.x - kept.width) < width * ROOM_BESIDE).map((kept) => kept.y));

/** `place`: what the picture fills, in words: the frame, or the place the animation has in it. `keepClear`: the places under a speaker over it, where nothing can stand (RS P5). `room`: what its diagram places. */
function spaceFaults(name: string, seen: Seen[], viewport: ViewBox, place: string, keepClear: readonly ViewBox[], room: PanelRoom): string[] {
  const { width, height } = viewport;
  const tall = tallAdvice(viewport, goesDown(seen, room));
  const content = seen.filter((item) => !isBackdrop(item, width * height));
  if (content.length === 0) return [];
  const left = Math.max(0, Math.min(...content.map(({ box }) => box.x)));
  const top = Math.max(0, Math.min(...content.map(({ box }) => box.y)));
  const right = Math.min(width, Math.max(...content.map(({ box }) => box.x + box.width)));
  const bottom = Math.min(height, Math.max(...content.map(({ box }) => box.y + box.height)));
  const faults: string[] = [];
  const bounds = { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
  // The place under a speaker counts on neither side: it is no content, and no room for any.
  const coverage = (bounds.width * bounds.height - areaWithin(bounds, keepClear)) / (width * height - areaWithin({ x: 0, y: 0, width, height }, keepClear));
  if (coverage < DESIGN_LIMITS.coverage) faults.push(`${name}: what is seen covers only ${Math.round(coverage * 100)}% of ${place}. Unless the emptiness is the point, make the leading thing larger or bring the camera closer.`);
  const floor = floorOf(viewport, keepClear);
  const below = (height - bottom) / height;
  const unfilled = (floor - bottom) / height;
  const band = `${Math.round(unfilled * 100)}% of ${place}`;
  const empty = floor < height ? `${band} above the speaker is empty` : `the bottom ${band} is empty${keepClear.length > 0 ? ' beside the speaker' : ''}`;
  const above = top / height;
  if (unfilled > DESIGN_LIMITS.emptyBand && unfilled > above * 2) faults.push(`${name}: ${empty}. Move things down or make them larger.${tall}${acrossAdvice(seen, room, viewport, keepClear)}`);
  if (above > DESIGN_LIMITS.emptyBand && above > below * 2) faults.push(`${name}: the top ${Math.round(above * 100)}% of ${place} is empty.${tall}`);
  return faults;
}

/** G2: the backdrop of an area (D12), a plate that takes the area's shape, which may change between pictures. */
const AREA_BACKDROP = /--area(-\d+)?$/;
const isAreaBackdrop = (element: Element): boolean => element.content.kind === 'plate' && AREA_BACKDROP.test(element.id);

/** `compact`: panels compact in either picture, whose change of shape is the compact look's (F7), and every panel (D4). */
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
 * `measurer`: what measures the width a text needs, in the project's font (the estimate by default). `panels`: the
 * panels of the answer, never checked for their shape: their children keep their size whatever the panel's shape (TM P8.3, D4);
 * a text cut on one of them gets the advice of panels (TM P8.10). `room`: the panels of each picture that could still grow in
 * their cell (`ExpandedScene.room`); only for them does the advice offer `hug` (TM P8.fix, B2). After the pictures come the words of
 * a drawing a key picture shows that hardly show on what is behind them, where that is sure (`drawingContrast`, the project's theme as it is).
 */
export function designFaults(project: Project, compact: CompactPanels = new Map(), measurer: TextMeasurer = estimateMeasurer, panels: ReadonlySet<string> = NONE, room: PanelRooms = new Map()): string[] {
  const measuring = measuringFor(project.theme, measurer);
  const keys = project.story.snapshots.filter((snapshot) => (snapshot.kind ?? 'key') === 'key' && !isSpeakerOnly(snapshot));
  let before: Seen[] = [];
  let viewportBefore: ViewBox | null = null;
  let compactBefore: ReadonlySet<string> = NONE;
  const picture = keys.flatMap((snapshot) => {
    const name = `Picture "${snapshot.title || snapshot.id}"`;
    const seen = seenElements(project, snapshot);
    const { viewport } = viewOf(project, snapshot);
    // A viewport of another size lays a card out again: only pictures of one size are neighbours for its shape.
    const neighbour = viewportBefore !== null && isSameSize(viewportBefore, viewport) ? before : [];
    const compactNow = compact.get(snapshot.id) ?? NONE;
    const shapeExempt = new Set([...compactBefore, ...compactNow, ...panels]);
    const roomHere = room.get(snapshot.id) ?? NO_ROOM;
    const place = isSameSize(viewport, outputBox(project.frame)) ? 'the frame' : 'the place the animation has';
    const faults = [...sizeFaults(name, seen, measuring, smallTextIds(snapshot), { compact: compactNow, panels, room: roomHere }, viewport), ...spaceFaults(name, seen, viewport, place, keepClearIn(project, snapshot), roomHere), ...shapeFaults(name, neighbour, seen, shapeExempt)];
    before = seen;
    viewportBefore = viewport;
    compactBefore = compactNow;
    return faults;
  });
  // Words in a drawing, judged in the key pictures that show it; warnings (meaning tones) are for the author, not the model.
  return [...picture, ...drawingContrast(project).faults.map(({ line }) => line)];
}
