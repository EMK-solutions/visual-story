import { isPlaceholderId } from '../areas/checks';
import { isBackdropId, isDividerId } from '../areas/drawn';
import type { DrawingContent } from '../drawing';
import { estimateMeasurer, measuringFor, type Measuring, type TextMeasurer } from '../measure';
import { keepClearIn } from '../staging/speaker';
import { isSpeakerOnly, stagingOf } from '../staging/types';
import { viewOf } from '../staging/viewport';
import { oneLineNeed } from '../text-lines';
import { BOX_LINE_HEIGHT, STATEMENT_FONT, TEXT_STYLES, textFont, textKindOf } from '../text-styles';
import type { Element, Project, SlotContent, Snapshot, ViewBox } from '../types';
import { textAlignOf } from '../verbs/element-parts';
import { seenElements } from './design-faults';
import { CAMERA_ADVICE, MAX_IDS, NO_PANEL_UNITS, advice, cellAdvice, listed, quoted, type Covered, type PanelUnits, type Place } from './keep-clear-advice';
import { KEEP_CLEAR_LIMITS, areaOf, drawnIn, drawnUnder, inDrawing, isDeep, shareIn, sharedBox, type DrawnUnder, type PlainBox } from './keep-clear-parts';

export { cornerGrid, type PanelUnits } from './keep-clear-advice';
export { KEEP_CLEAR_LIMITS } from './keep-clear-parts';

/**
 * What a speaker who stands over a corner of the picture covers (RS P5, ADR-015), as faults a model gets back. Only
 * pictures at rest are checked: in a move, things may pass under the speaker. The place comes from `keepClearIn`.
 */

type Seen = ReturnType<typeof seenElements>[number];

const MAX_WORDS = 3;
const MAX_PICTURES = 3;
/** Float error a box that reaches the edge of the picture may carry. */
const EDGE = 1;
/** A thing more than this share outside the view is a neighbour a zoom left behind, as in `pictureFaults`. */
const MAX_OUTSIDE = 0.5;
/** Share of a shape that must be in view where another picture shows it free. */
const SHOWN = 0.9;
/** Another picture shows a part of a drawing free only at this share of its size here, or larger: an overview does not stand in for a zoom. */
const SAME_SIZE = 0.75;
/** Font of the label of a shape: a share of its height, at most this size (world units; `Stage.tsx`). */
const SHAPE_LABEL = { share: 0.36, most: 56 } as const;

// ---------------------------------------------------------------- content or ground

const GROUND_KINDS: ReadonlySet<SlotContent['kind']> = new Set<SlotContent['kind']>(['group', 'plate', 'card', 'shape', 'lane', 'map', 'map-region']);

/** Whether a box reaches from edge to edge of the picture, across or down. */
const isEdgeToEdge = (box: PlainBox, { width, height }: PlainBox): boolean =>
  (box.x <= EDGE && box.x + box.width >= width - EDGE) || (box.y <= EDGE && box.y + box.height >= height - EDGE);

/** The share of the picture a box fills. */
const fills = (box: PlainBox, picture: PlainBox): number => areaOf(sharedBox(box, picture)) / areaOf(picture);

/** Whether other things may stand on an element that is no drawing, so that it may run on under the speaker. An area gives a thing its size, so size alone says nothing of it there. */
const isGround = ({ element, box }: Seen, picture: PlainBox, isInArea: boolean): boolean =>
  GROUND_KINDS.has(element.content.kind) && (isEdgeToEdge(box, picture) || (!isInArea && fills(box, picture) > KEEP_CLEAR_LIMITS.ground));

const isLargeDrawing = ({ element, box }: Seen, picture: PlainBox): boolean =>
  element.content.kind === 'drawing' && (isEdgeToEdge(box, picture) || fills(box, picture) > KEEP_CLEAR_LIMITS.largeDrawing);

/** What is seen of an element: the words of a text of one line, a drawing without its empty strips, else its box. */
function drawnBox({ element, box }: Seen, elements: readonly Element[], measuring: Measuring): PlainBox {
  const { content } = element;
  if (content.kind === 'drawing') return drawnIn(content, box).box;
  if (content.kind !== 'text' || content.style === 'body' || content.lines === 2) return box;
  const width = Math.min(box.width, oneLineNeed(measuring, content.text, box.height, textKindOf(content), element.look?.weight));
  const height = Math.min(box.height, textFont(box.height) * BOX_LINE_HEIGHT);
  // A text without a style is a statement, which stands in the middle.
  const align = content.style === undefined ? 'center' : textAlignOf(elements, element);
  const free = box.width - width;
  return { width, height, x: box.x + (align === 'left' ? 0 : align === 'center' ? free / 2 : free), y: box.y + (box.height - height) / 2 };
}

/** The words a shape or a lane draws on itself, or null. `scale`: pixels per world unit. */
function labelBox({ element: { content }, box }: Seen, measuring: Measuring, scale: number): PlainBox | null {
  const text = content.kind === 'shape' ? content.label : content.kind === 'lane' ? content.title : undefined;
  if (!text) return null;
  const isLane = content.kind === 'lane';
  const font = isLane ? TEXT_STYLES.lane.size * scale : Math.min(box.height * SHAPE_LABEL.share, SHAPE_LABEL.most * scale);
  const size = { width: Math.min(box.width, oneLineNeed(measuring, text, font / STATEMENT_FONT, 'statement')), height: font * BOX_LINE_HEIGHT };
  if (isLane) return { ...size, x: box.x + TEXT_STYLES.lane.inset * scale, y: box.y + TEXT_STYLES.lane.inset * scale };
  return { ...size, x: box.x + (box.width - size.width) / 2, y: box.y + (box.height - size.height) / 2 };
}

/** The backdrop or the divider of an area: made to lie behind and between things. */
const isAreaPart = ({ id, parentId }: Element): boolean => (isBackdropId(id) && parentId === undefined) || isDividerId(id);

const isCovered = (box: PlainBox, place: PlainBox): boolean => shareIn(box, place) > KEEP_CLEAR_LIMITS.covered || isDeep(box, place);

/** The ids above an element, its parent first. */
function ancestorsOf(byId: ReadonlyMap<string, Element>, id: string): string[] {
  const parent = byId.get(id)?.parentId;
  return parent === undefined ? [] : [parent, ...ancestorsOf(byId, parent)];
}

// ---------------------------------------------------------------- one picture

/** An element that hides something under the speaker. `box`: what of it is judged. */
interface Hit {
  item: Seen;
  box: PlainBox;
  isInArea: boolean;
  /** Only its words lie there; the shape itself is a ground. */
  isLabel: boolean;
  isLarge: boolean;
}
interface GroundHit {
  id: string;
  content: DrawingContent;
  units: PlainBox;
  under: DrawnUnder;
  isInArea: boolean;
}

const pictureOf = ({ project, snapshot }: Pick<Place, 'project' | 'snapshot'>): PlainBox => {
  const { width, height } = viewOf(project, snapshot).viewport;
  return { x: 0, y: 0, width, height };
};

/**
 * Whether another picture at rest shows a part of a drawing free: in view, not under a speaker, and about as large as here.
 * A camera that goes from station to station leaves the last one in the corner, and nothing is lost by it. `part`: in the
 * drawing's units; `here`: its scale in this picture.
 */
function isShownFree({ project, snapshot }: Place, id: string, part: PlainBox, here: number): boolean {
  return restingPictures(project).some((other) => {
    if (other.id === snapshot.id || isSpeakerOnly(other)) return false;
    const item = seenElements(project, other).find(({ element }) => element.id === id);
    if (item === undefined || item.element.content.kind !== 'drawing') return false;
    const { box: drawn, scale } = drawnIn(item.element.content, item.box);
    if (scale < here * SAME_SIZE) return false;
    const seen = { x: drawn.x + part.x * scale, y: drawn.y + part.y * scale, width: part.width * scale, height: part.height * scale };
    return shareIn(seen, pictureOf({ project, snapshot: other })) >= SHOWN && keepClearIn(project, other).every((kept) => !isCovered(seen, kept));
  });
}

/** What a picture hides in the place: whole elements, and parts of drawings whose ground runs on there. */
function hitsIn(place: Place, measuring: Measuring): { hits: Hit[]; grounds: GroundHit[]; seen: Seen[] } {
  const { project, snapshot, box: kept } = place;
  const { elements } = project.story;
  const byId = new Map(elements.map((element) => [element.id, element]));
  const picture = pictureOf(place);
  const scale = picture.width / viewOf(project, snapshot).camera.width;
  const placed = new Set((snapshot.areas ?? []).flatMap(({ ids }) => ids ?? []));
  const seen = seenElements(project, snapshot);
  const hits: Hit[] = [];
  const grounds: GroundHit[] = [];
  for (const item of seen) {
    const { element } = item;
    if (isAreaPart(element)) continue;
    const isInArea = isPlaceholderId(element.id) || [element.id, ...ancestorsOf(byId, element.id)].some((id) => placed.has(id));
    const box = drawnBox(item, elements, measuring);
    const drawn = { element, box };
    if (element.content.kind === 'drawing' && isLargeDrawing(drawn, picture)) {
      const { units, scale: perUnit } = inDrawing(element.content, item.box, kept);
      const all = drawnUnder(element.content, units, perUnit);
      // A drawing seen whole and without a ground, such as a chart, is content here whatever another picture shows of it.
      const isScene = all.hasGround || shareIn(box, picture) < SHOWN;
      const isLost = (part: PlainBox): boolean => !isScene || !isShownFree(place, element.id, part, perUnit);
      const under = { ...all, words: all.words.filter(({ box: word }) => isLost(word)), shapes: all.shapes.filter(isLost) };
      if (under.words.length === 0 && under.shapes.length === 0) continue;
      if (under.hasGround) grounds.push({ id: element.id, content: element.content, units, under, isInArea });
      else hits.push({ item, box, isInArea, isLabel: false, isLarge: true });
      continue;
    }
    if (isGround(drawn, picture, isInArea)) {
      const label = labelBox(item, measuring, scale);
      if (label !== null && isCovered(label, kept)) hits.push({ item, box: label, isInArea, isLabel: true, isLarge: true });
      continue;
    }
    if (fills(item.box, picture) * areaOf(picture) < areaOf(item.box) * (1 - MAX_OUTSIDE)) continue;
    if (isCovered(box, kept)) hits.push({ item, box, isInArea, isLabel: false, isLarge: fills(box, picture) > KEEP_CLEAR_LIMITS.largeDrawing });
  }
  return { hits, grounds, seen };
}

// ---------------------------------------------------------------- the texts

/** One fault: what follows the picture's name. The same words for several pictures become one line. */
interface Line {
  title: string;
  rest: string;
  isDrawing: boolean;
}

const placeWords = ({ x, y, width, height }: PlainBox): string => `x ${Math.round(x)} to ${Math.round(x + width)} and y ${Math.round(y)} to ${Math.round(y + height)}`;
const coversWords = ({ corner }: Place): string => `the speaker in the bottom ${corner === 'bottom-left' ? 'left' : 'right'} corner covers`;
const titleOf = ({ title, id }: Snapshot): string => title || id;

/** What the check calls an element: the placeholders of a slots area share its name. */
const nameOf = (id: string): string => (isPlaceholderId(id) ? id.replace(/--slot-\d+$/, '') : id);

function shownName({ item: { element }, isLabel }: Hit): string {
  if (isPlaceholderId(element.id)) return `the empty slots of the area "${nameOf(element.id)}"`;
  return isLabel ? `the label of "${element.id}"` : `"${element.id}"`;
}

/** The camera and the box of a drawing in every picture that shows it, as one text each. */
function viewsOf(project: Project, id: string): Set<string> {
  const views = project.story.snapshots.filter((snapshot) => !isSpeakerOnly(snapshot)).flatMap((snapshot) => {
    const box = seenElements(project, snapshot).find(({ element }) => element.id === id)?.box;
    const { viewport, camera } = viewOf(project, snapshot);
    const isInView = box !== undefined && areaOf(sharedBox(box, { x: 0, y: 0, width: viewport.width, height: viewport.height })) > 0;
    return isInView ? [[camera, box].flatMap(({ x, y, width, height }) => [x, y, width, height].map(Math.round)).join(' ')] : [];
  });
  return new Set(views);
}

/** The line of a drawing whose ground runs on under the speaker. Its parts may only go where no other picture shows them from elsewhere. */
function groundLine(place: Place, { id, units, under: { words, shapes }, isInArea }: GroundHit): string {
  const hidden = [
    ...(words.length > 0 ? [`the words ${listed(quoted([...new Set(words.map(({ text }) => text))]), MAX_WORDS)}`] : []),
    ...(shapes.length > 0 ? [`${shapes.length} shape${shapes.length === 1 ? '' : 's'}`] : []),
  ];
  const hasAreas = (place.snapshot.areas ?? []).length > 0;
  const move = isInArea ? cellAdvice(place).slice(1) : hasAreas ? 'Write its box so that they stand beside or above the speaker.' : `${CAMERA_ADVICE}.`;
  const end = viewsOf(place.project, id).size <= 1 ? ' Or draw only its ground there (floor, wall, sky).' : ' Keep them in the drawing: other pictures show it from elsewhere.';
  return `${coversWords(place)} ${hidden.join(' and ')} of the drawing "${id}": in its units the place is ${placeWords(units)}. ${move}${end}`;
}

/** The lines of one place. `named`: what was named for this picture before, a name each; what is named here is added. */
function placeLines(place: Place, measuring: Measuring, named: Set<string>, panels: PanelUnits): Line[] {
  const { hits, grounds, seen } = hitsIn(place, measuring);
  const byId = new Map(place.project.story.elements.map((element) => [element.id, element]));
  const boxes = new Map(seen.map(({ element, box }) => [element.id, box]));
  const hitIds = new Set(hits.filter(({ isLabel }) => !isLabel).map(({ item }) => item.element.id));
  const found = new Map<string, { hit: Hit; share: number }>();
  for (const hit of hits) {
    const { id } = hit.item.element;
    const name = nameOf(id);
    if (named.has(name) || ancestorsOf(byId, id).some((above) => hitIds.has(above))) continue;
    const before = found.get(name);
    found.set(name, { hit: before?.hit ?? hit, share: Math.max(shareIn(hit.box, place.box), before?.share ?? 0) });
  }
  const title = titleOf(place.snapshot);
  const drawings = grounds.filter(({ id }) => !named.has(id)).map((ground): Line => ({ title, rest: groundLine(place, ground), isDrawing: true }));
  for (const name of [...found.keys(), ...grounds.map(({ id }) => id)]) named.add(name);
  if (found.size === 0) return drawings;
  const list = [...found.values()].map(({ hit, share }) => `${shownName(hit)} (${Math.max(1, Math.round(share * 100))}% of ${isPlaceholderId(hit.item.element.id) ? 'one' : 'it'})`);
  const covered = [...found.values()].map(({ hit: { item: { element }, box, isInArea, isLarge } }): Covered => ({ element, box, parent: boxes.get(element.parentId ?? ''), isInArea, isLarge }));
  const rest = `${coversWords(place)} ${listed(list, MAX_IDS)}. The place ${placeWords(place.box)} of what is seen stays free.${advice(place, covered, panels)}`;
  return [{ title, rest, isDrawing: false }, ...drawings];
}

/** The lines as faults: a drawing that hides the same in several pictures has one, where the first of them stands. */
function joined(lines: readonly Line[]): string[] {
  const titles = new Map<string, string[]>();
  for (const { title, rest, isDrawing } of lines) if (isDrawing) titles.set(rest, [...(titles.get(rest) ?? []), title]);
  const isFirst = ({ rest, isDrawing }: Line, index: number): boolean => !isDrawing || lines.findIndex((other) => other.rest === rest) === index;
  return lines.filter(isFirst).map(({ title, rest, isDrawing }) => {
    const all = isDrawing ? (titles.get(rest) ?? [title]) : [title];
    return `Picture${all.length === 1 ? '' : 's'} ${listed(quoted(all), MAX_PICTURES)}: ${rest}`;
  });
}

// ---------------------------------------------------------------- the check

/** The pictures at rest: the key snapshots, then the interim ones that a beat shows. */
function restingPictures({ story }: Project): Snapshot[] {
  const shown = new Set(story.sceneIds.flatMap((id) => (story.scenes[id]?.beats ?? []).map(({ snapshotId }) => snapshotId)));
  const isKey = ({ kind }: Snapshot): boolean => (kind ?? 'key') === 'key';
  return [...story.snapshots.filter(isKey), ...story.snapshots.filter((snapshot) => !isKey(snapshot) && shown.has(snapshot.id))];
}

/**
 * What a speaker in a corner covers in the pictures at rest, one or more lines per picture; [] without `over`. `panels`:
 * what the assembly knows of the panels, for advice in their units (without it the advice names no numbers there).
 */
export function keepClearFaults(project: Project, measurer: TextMeasurer = estimateMeasurer, panels: PanelUnits = NO_PANEL_UNITS): string[] {
  const measuring = measuringFor(project.theme, measurer);
  const namedIn = new Map<string, Set<string>>();
  const lines = restingPictures(project).flatMap((snapshot) => {
    const staging = stagingOf(snapshot);
    if (staging.kind !== 'over') return [];
    // The steps of a `reveal` are pictures of their key snapshot.
    const picture = snapshot.id.replace(/--step-\d+$/, '');
    const named = namedIn.get(picture) ?? new Set<string>();
    namedIn.set(picture, named);
    return keepClearIn(project, snapshot).flatMap((box: ViewBox) => placeLines({ project, snapshot, corner: staging.corner, box }, measuring, named, panels));
  });
  return joined(lines);
}
