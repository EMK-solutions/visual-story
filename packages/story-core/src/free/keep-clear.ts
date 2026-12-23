import { isPlaceholderId } from '../areas/checks';
import { isBackdropId, isDividerId } from '../areas/drawn';
import type { DrawingContent, DrawingNode } from '../drawing';
import { boxOf, isPainted, itemsOf } from '../drawing-paint';
import { estimateMeasurer, measuringFor, type Measuring, type TextMeasurer } from '../measure';
import { isLandscape } from '../staging/boxes';
import { keepClearIn } from '../staging/speaker';
import { stagingOf } from '../staging/types';
import { viewOf } from '../staging/viewport';
import { oneLineNeed } from '../text-lines';
import { textKindOf } from '../text-styles';
import type { Element, Frame, Project, SlotContent, Snapshot, ViewBox } from '../types';
import { textAlignOf } from '../verbs/element-parts';
import { seenElements } from './design-faults';

/**
 * What a speaker who stands over a corner of the picture covers (RS P5, ADR-015), as faults a model gets back. Only
 * pictures at rest are checked: in a move, things may pass under the speaker. The place comes from `keepClearIn`.
 */

/** What the check of the place under a speaker in a corner allows. Sizes in pixels as seen. */
export const KEEP_CLEAR_LIMITS = {
  /** Share of an element's own box that may lie in the place. */
  covered: 0.02,
  /** An overlap deeper than this both ways counts whatever its share: 36 px of a large panel are under 2% of it. */
  deepest: 24,
  /** An element that holds or grounds others is a ground above this share of the picture … */
  ground: 0.5,
  /** … and a drawing above this one. */
  groundDrawing: 0.4,
  /** A shape in a ground drawing is hidden when more than this share of it lies in the place. */
  shape: 0.5,
  /** Thinner or fainter shapes are lines, shadows and texture. */
  thinnest: 24,
  faintest: 0.3,
  /** Room the advice leaves beside the place. */
  gap: 24,
} as const;

type Seen = ReturnType<typeof seenElements>[number];
type Box = Seen['box'];
type Corner = 'bottom-left' | 'bottom-right';

/** Most ids and most words in one line. */
const MAX_IDS = 5;
const MAX_WORDS = 3;
/** Float error a box that reaches the edge of the picture may carry. */
const EDGE = 1;

/** The part two boxes share; its sides are 0 when they lie apart. */
function sharedBox(a: Box, b: Box): { width: number; height: number } {
  return {
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)),
  };
}

const areaOf = ({ width, height }: { width: number; height: number }): number => width * height;

/** The share of `box` that lies in `place`. */
const shareIn = (box: Box, place: Box): number => (areaOf(box) > 0 ? areaOf(sharedBox(box, place)) / areaOf(box) : 0);

// ---------------------------------------------------------------- content or ground

const GROUND_KINDS: ReadonlySet<SlotContent['kind']> = new Set<SlotContent['kind']>(['group', 'plate', 'card', 'shape', 'lane', 'map', 'map-region']);

/** Where a drawing is drawn in its box: it keeps its shape. `scale`: pixels per unit of the drawing. */
function drawnIn({ width, height }: DrawingContent, box: Box): { box: Box; scale: number } {
  const scale = Math.min(box.width / width, box.height / height);
  const size = { width: width * scale, height: height * scale };
  return { box: { x: box.x + (box.width - size.width) / 2, y: box.y + (box.height - size.height) / 2, ...size }, scale };
}

/** Whether other things may stand on an element, so that it may run on under the speaker. */
function isGround({ element, box }: Seen, picture: Box): boolean {
  const isDrawing = element.content.kind === 'drawing';
  if (!isDrawing && !GROUND_KINDS.has(element.content.kind)) return false;
  const isAcross = box.x <= EDGE && box.x + box.width >= picture.width - EDGE;
  const isDown = box.y <= EDGE && box.y + box.height >= picture.height - EDGE;
  if (isAcross || isDown) return true;
  return areaOf(sharedBox(box, picture)) > areaOf(picture) * (isDrawing ? KEEP_CLEAR_LIMITS.groundDrawing : KEEP_CLEAR_LIMITS.ground);
}

/** What is seen of an element: the words of a text of one line, a drawing without its empty strips, else its box. */
function drawnBox({ element, box }: Seen, elements: readonly Element[], measuring: Measuring): Box {
  const { content } = element;
  if (content.kind === 'drawing') return drawnIn(content, box).box;
  if (content.kind !== 'text' || content.style === 'body' || content.lines === 2) return box;
  const width = Math.min(box.width, oneLineNeed(measuring, content.text, box.height, textKindOf(content), element.look?.weight));
  // A text without a style is a statement, which stands in the middle.
  const align = content.style === undefined ? 'center' : textAlignOf(elements, element);
  const free = box.width - width;
  return { ...box, width, x: box.x + (align === 'left' ? 0 : align === 'center' ? free / 2 : free) };
}

/** The backdrop or the divider of an area: made to lie behind and between things. */
const isAreaPart = ({ id, parentId }: Element): boolean => (isBackdropId(id) && parentId === undefined) || isDividerId(id);

function isCovered(box: Box, place: Box): boolean {
  const { width, height } = sharedBox(box, place);
  return shareIn(box, place) > KEEP_CLEAR_LIMITS.covered || Math.min(width, height) > KEEP_CLEAR_LIMITS.deepest;
}

/** The ids above an element, its parent first. */
function ancestorsOf(byId: ReadonlyMap<string, Element>, id: string): string[] {
  const parent = byId.get(id)?.parentId;
  return parent === undefined ? [] : [parent, ...ancestorsOf(byId, parent)];
}

// ---------------------------------------------------------------- inside a drawing

/** How opaque the groups around each part leave it, in the order of `itemsOf`. */
const groupOpacities = (parts: readonly DrawingNode[], around = 1): number[] =>
  parts.flatMap(({ tag, attrs, children }) => (tag === 'g' ? groupOpacities(children ?? [], around * (attrs?.opacity ?? 1) * (attrs?.fillOpacity ?? 1)) : [around]));

/** The words of a drawing that lie in the place, and how many of its shapes are mostly hidden there. `place`: in the drawing's units. */
function hiddenParts({ parts }: DrawingContent, place: Box, scale: number): { words: string[]; shapes: number } {
  const opacities = groupOpacities(parts);
  const words = new Set<string>();
  let shapes = 0;
  itemsOf(parts).forEach((item, index) => {
    const { x0, y0, x1, y1 } = boxOf(item);
    // A part whose place cannot be told.
    if (!isPainted(item) || !Number.isFinite(x1 - x0) || !Number.isFinite(y1 - y0)) return;
    const box = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    if (item.node.tag === 'text') {
      const text = (item.node.text ?? '').trim();
      if (text !== '' && shareIn(box, place) > KEEP_CLEAR_LIMITS.covered) words.add(text);
      return;
    }
    const isThin = Math.min(box.width, box.height) * scale < KEEP_CLEAR_LIMITS.thinnest;
    const isFaint = item.alpha * (opacities[index] ?? 1) < KEEP_CLEAR_LIMITS.faintest;
    if (!isThin && !isFaint && areaOf(box) < areaOf(place) && shareIn(box, place) > KEEP_CLEAR_LIMITS.shape) shapes += 1;
  });
  return { words: [...words], shapes };
}

// ---------------------------------------------------------------- the texts

/** At most `most` of them, then how many more. */
const listed = (items: readonly string[], most: number): string => `${items.slice(0, most).join(', ')}${items.length > most ? ` and ${items.length - most} more` : ''}`;
const quoted = (texts: readonly string[]): string[] => texts.map((text) => `"${text}"`);

/** A grid with an empty cell under the speaker. */
export function cornerGrid(corner: Corner, frame: Frame): string {
  if (!isLandscape(frame)) return '"template": ["header", "main", "."], "rows": ["auto", "1fr", "38%"]';
  return corner === 'bottom-left' ? '"template": ["header header", ". main"], "columns": ["30%", "1fr"]' : '"template": ["header header", "main ."], "columns": ["1fr", "30%"]';
}

/** One place under the speaker in one picture. */
interface Place {
  project: Project;
  snapshot: Snapshot;
  corner: Corner;
  box: Box;
}

const placeWords = ({ x, y, width, height }: Box): string => `x ${Math.round(x)} to ${Math.round(x + width)} and y ${Math.round(y)} to ${Math.round(y + height)}`;
const coversWords = ({ snapshot, corner }: Place): string => `Picture "${snapshot.title || snapshot.id}": the speaker in the bottom ${corner === 'bottom-left' ? 'left' : 'right'} corner covers`;

/** How to leave the place free: an empty cell for what stands in an area, a box beside or above it for the rest. */
function advice({ project, snapshot, corner, box }: Place, ids: readonly string[], byId: ReadonlyMap<string, Element>): string {
  const { viewport, camera } = viewOf(project, snapshot);
  const perPixel = camera.width / viewport.width;
  const { gap } = KEEP_CLEAR_LIMITS;
  const side = Math.round(camera.x + (corner === 'bottom-left' ? box.x + box.width + gap : box.x - gap) * perPixel);
  const beside = `${corner === 'bottom-left' ? 'right' : 'left'} of x ${side}`;
  const above = `above y ${Math.round(camera.y + (box.y - gap) * perPixel)}`;
  const areas = snapshot.areas ?? [];
  if (areas.length === 0) return ` Write their boxes ${beside} or ${above} (world units), or aim the camera so that they stand there.`;
  const placed = new Set(areas.flatMap((area) => area.ids ?? []));
  const loose = ids.filter((id) => !isPlaceholderId(id) && ![id, ...ancestorsOf(byId, id)].some((each) => placed.has(each)));
  return [
    loose.length < ids.length ? ` Give that corner an empty cell, ".", so that every area, a footer too, ends beside it or above it, such as ${cornerGrid(corner, project.frame)}.` : '',
    loose.length > 0 ? ` ${listed(quoted(loose), MAX_IDS)}: pin to a top corner, or write a box ${beside} or ${above}.` : '',
  ].join('');
}

function drawingFault(place: Place, id: string, content: DrawingContent, box: Box): string[] {
  const { box: drawn, scale } = drawnIn(content, box);
  const units = { x: (place.box.x - drawn.x) / scale, y: (place.box.y - drawn.y) / scale, width: place.box.width / scale, height: place.box.height / scale };
  const { words, shapes } = hiddenParts(content, units, scale);
  const hidden = [
    ...(words.length > 0 ? [`the words ${listed(quoted(words), MAX_WORDS)}`] : []),
    ...(shapes > 0 ? [`${shapes} shape${shapes === 1 ? '' : 's'}`] : []),
  ];
  if (hidden.length === 0) return [];
  return [`${coversWords(place)} ${hidden.join(' and ')} of the drawing "${id}". Draw only its ground there (floor, wall, sky): in the drawing's units the place is ${placeWords(units)}.`];
}

// ---------------------------------------------------------------- the check

/** What a fault calls an element: the placeholders of a slots leaf share the leaf's name. */
const nameOf = (id: string): string => (isPlaceholderId(id) ? id.replace(/--slot-\d+$/, '') : id);

/** The lines of one place. `named`: what was named for this picture before, a name each; what is named here is added. */
function placeFaults(place: Place, measuring: Measuring, named: Set<string>): string[] {
  const { project, snapshot, box: kept } = place;
  const { elements } = project.story;
  const byId = new Map(elements.map((element) => [element.id, element]));
  const { width, height } = viewOf(project, snapshot).viewport;
  const seen = seenElements(project, snapshot)
    .filter(({ element }) => !isAreaPart(element))
    .map((item) => ({ element: item.element, whole: item.box, box: drawnBox(item, elements, measuring) }))
    .map((item) => ({ ...item, isGround: isGround(item, { x: 0, y: 0, width, height }) }));

  const covered = seen.filter(({ box, isGround: ground }) => !ground && isCovered(box, kept));
  const coveredIds = new Set(covered.map(({ element }) => element.id));
  const found = new Map<string, { id: string; share: number }>();
  for (const { element, box } of covered) {
    const name = nameOf(element.id);
    if (named.has(name) || ancestorsOf(byId, element.id).some((id) => coveredIds.has(id))) continue;
    const share = Math.max(shareIn(box, kept), found.get(name)?.share ?? 0);
    found.set(name, { id: found.get(name)?.id ?? element.id, share });
  }
  const drawings = seen.flatMap(({ element, whole, isGround: ground }) => {
    const lines = ground && element.content.kind === 'drawing' && !named.has(element.id) ? drawingFault(place, element.id, element.content, whole) : [];
    if (lines.length > 0) named.add(element.id);
    return lines;
  });
  for (const name of found.keys()) named.add(name);
  if (found.size === 0) return drawings;
  const list = [...found].map(([name, { share }]) => `"${name}" (${Math.max(1, Math.round(share * 100))}% of it)`);
  const ids = [...found.values()].map(({ id }) => id);
  return [`${coversWords(place)} ${listed(list, MAX_IDS)}. The place ${placeWords(kept)} of what is seen stays free.${advice(place, ids, byId)}`, ...drawings];
}

/** The pictures at rest: the key snapshots, then the interim ones that a beat shows. */
function restingPictures({ story }: Project): Snapshot[] {
  const shown = new Set(story.sceneIds.flatMap((id) => (story.scenes[id]?.beats ?? []).map(({ snapshotId }) => snapshotId)));
  const isKey = ({ kind }: Snapshot): boolean => (kind ?? 'key') === 'key';
  return [...story.snapshots.filter(isKey), ...story.snapshots.filter((snapshot) => !isKey(snapshot) && shown.has(snapshot.id))];
}

/** What a speaker in a corner covers in the pictures at rest, one or more lines per picture; [] without `over`. */
export function keepClearFaults(project: Project, measurer: TextMeasurer = estimateMeasurer): string[] {
  const measuring = measuringFor(project.theme, measurer);
  const namedIn = new Map<string, Set<string>>();
  return restingPictures(project).flatMap((snapshot) => {
    const staging = stagingOf(snapshot);
    if (staging.kind !== 'over') return [];
    // The steps of a `reveal` are pictures of their key snapshot.
    const picture = snapshot.id.replace(/--step-\d+$/, '');
    const named = namedIn.get(picture) ?? new Set<string>();
    namedIn.set(picture, named);
    return keepClearIn(project, snapshot).flatMap((box: ViewBox) => placeFaults({ project, snapshot, corner: staging.corner, box }, measuring, named));
  });
}
