import { toView } from '../anchor';
import { isPlaceholderId } from '../areas/checks';
import { isBackdropId, isDividerId } from '../areas/drawn';
import { isVersionOf } from '../areas/texts';
import type { SnapshotArea } from '../areas/types';
import { itemsOf } from '../drawing-paint';
import { templateCopyId } from '../free/templates';
import { isStrokeContent, kindTitle } from '../kinds';
import { insideOf, resolveWorldStates } from '../nesting';
import { isSpeakerOnly } from '../staging/types';
import { viewOf } from '../staging/viewport';
import type { Camera, Element, ElementState, Project, SlotContent, Snapshot } from '../types';
import { shortWords } from './blocks';
import type { KeyFramesSheet } from './sheet';
import { SEEN_OPACITY } from './types';

/**
 * The parts of a key frame an author can select and write a note on (ADR-012): its areas and the elements seen in it, as a
 * tree with boxes in the view and names for people; what a click reaches; and how a part is called in a request to the
 * model. Pure; works on a stored project as it is.
 */

export const FRAME_PART_KINDS = ['area', 'element'] as const;
export type FramePartKind = (typeof FRAME_PART_KINDS)[number];

/** An area by its name, an element by its id in the project. */
export interface FramePartRef {
  kind: FramePartKind;
  id: string;
}

/** Where a note was written: a key frame, and a part of it. The type of a note's `on`. */
export interface NoteOrigin {
  frameId: string;
  part?: FramePartRef;
}

type Box = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };

export interface FramePart extends FramePartRef {
  /** For people. */
  name: string;
  /** Shares (0 to 1) of what the camera shows, so of the frame's viewport, cut at its edges. */
  box: Box;
  children: FramePart[];
}

export type FramePartsSide = { project: Project; sheet: Pick<KeyFramesSheet, 'keyVisuals'> };

/** What the engine puts between an id and the name of something it makes for it: a panel's child, a copy's part. */
const ID_MARK = '--';
const HAS_LETTER = /\p{L}/u;
/** Box sizes are compared in 1/10 000 of the view. */
const SIZE_STEPS = 10_000;

/** What the tree of one key frame is built from. */
interface Still {
  elements: readonly Element[];
  byId: ReadonlyMap<string, Element>;
  keyVisuals: FramePartsSide['sheet']['keyVisuals'];
  world: Readonly<Record<string, ElementState>>;
  /** The boxes of the element parts, by id. */
  boxes: ReadonlyMap<string, Box>;
  /** The areas that are parts, in stored order. */
  areas: ReadonlyArray<{ area: SnapshotArea; box: Box }>;
}

/** A world box in the view, cut at its edges; null when nothing of it is left. */
function viewBox(box: Box, camera: Camera): Box | null {
  const seen = toView({ ...box, opacity: 1 }, camera);
  const cut = (value: number): number => Math.min(1, Math.max(0, value));
  const [left, top] = [cut(seen.x), cut(seen.y)];
  const [width, height] = [cut(seen.x + seen.width) - left, cut(seen.y + seen.height) - top];
  return width > 0 && height > 0 ? { x: left, y: top, width, height } : null;
}

/** A backdrop stands on its own: a child or a template's part that the model named `area` is no backdrop. */
export const isBackdrop = ({ id, parentId, template }: Element): boolean => isBackdropId(id) && parentId === undefined && template?.part === undefined;

const isEngineDrawn = (element: Element): boolean => isBackdrop(element) || isDividerId(element.id) || isPlaceholderId(element.id);

const isSeen = (state: ElementState | undefined): state is ElementState => state !== undefined && state.opacity > SEEN_OPACITY;

/** Everything inside a map that is tipped back in this still: such a map is one part. */
function onTiltedMaps(elements: readonly Element[], snapshot: Snapshot): Set<string> {
  const tilted = elements.filter(({ id, content }) => content.kind === 'map' && (snapshot.states[id]?.tilt ?? 0) > 0);
  return new Set(tilted.flatMap(({ id }) => [...insideOf(elements, id)]));
}

function stillOf({ project, sheet }: FramePartsSide, snapshot: Snapshot): Still {
  const { elements } = project.story;
  const { camera } = viewOf(project, snapshot);
  const world = resolveWorldStates(elements, snapshot.states);
  const hidden = onTiltedMaps(elements, snapshot);
  const boxes = new Map<string, Box>();
  for (const element of elements) {
    const { id, content } = element;
    const state = world[id];
    if (!isSeen(state) || isEngineDrawn(element) || isStrokeContent(content) || hidden.has(id)) continue;
    const box = viewBox(state, camera);
    if (box !== null) boxes.set(id, box);
  }
  const areas = (snapshot.areas ?? []).flatMap((area) => {
    const box = viewBox(area.box, camera);
    return box === null ? [] : [{ area, box }];
  });
  return { elements, byId: new Map(elements.map((element) => [element.id, element])), keyVisuals: sheet.keyVisuals, world, boxes, areas };
}

/** `aside-l` as "Aside l". */
function idWords(id: string): string {
  const words = id.replace(/[-_\s]+/g, ' ').trim();
  return shortWords(words.charAt(0).toUpperCase() + words.slice(1));
}

/** The words in a drawing, in drawn order; '' when none of them has a letter. */
function drawnWords(content: Extract<SlotContent, { kind: 'drawing' }>): string {
  const words = itemsOf(content.parts).flatMap(({ node }) => (node.tag === 'text' && node.text !== undefined ? [node.text] : [])).join(' ');
  return HAS_LETTER.test(words) ? words : '';
}

/** The words an element shows itself. The titles of an icon (its file name) and a drawing ("Drawing") say nothing of it. */
function ownWords(content: SlotContent): string {
  if (content.kind === 'icon') return '';
  return content.kind === 'drawing' ? drawnWords(content) : kindTitle(content);
}

/** The words that stand for an element that holds others: its first title, else its first text or drawing with a letter in it. */
function wordsInside(still: Still, id: string): string {
  const inside = insideOf(still.elements, id);
  const shown = still.elements.flatMap(({ id: each, content }) => {
    if ((content.kind !== 'text' && content.kind !== 'drawing') || !inside.has(each) || !isSeen(still.world[each])) return [];
    const words = ownWords(content);
    return words.trim() === '' ? [] : [{ words, isTitle: content.kind === 'text' && content.style === 'title' }];
  });
  return (shown.find(({ isTitle }) => isTitle) ?? shown.find(({ words }) => HAS_LETTER.test(words)))?.words ?? '';
}

/** Whether an element is another one, or a new wording of it: the engine numbers only the words of a text, so `card--text-2` in a group `card` is the model's own child. */
const showsElement = (id: string, base: Element | undefined): boolean => base !== undefined && (id === base.id || (base.content.kind === 'text' && isVersionOf(id, base.id)));

function elementName(still: Still, element: Element): string {
  const { id, content } = element;
  const visual = still.keyVisuals.find(({ elementId }) => showsElement(id, still.byId.get(elementId)));
  if (visual !== undefined) return shortWords(visual.name);
  const own = shortWords(ownWords(content));
  if (own !== '') return own;
  const held = shortWords(wordsInside(still, id));
  if (held !== '') return held;
  return idWords(id.split(ID_MARK).filter(Boolean).at(-1) ?? id);
}

/** The part an element hangs in: the area that lists it, else the nearest ancestor that is a part or stands in an area; null under the frame. */
function holderOf(still: Still, element: Element): FramePartRef | null {
  let current: Element | undefined = element;
  for (let steps = 0; current !== undefined && steps <= still.elements.length; steps += 1) {
    const { id, parentId }: Element = current;
    const listing = still.areas.find(({ area }) => area.ids?.includes(id));
    if (listing !== undefined) return { kind: 'area', id: listing.area.name };
    if (parentId !== undefined && still.boxes.has(parentId)) return { kind: 'element', id: parentId };
    current = parentId === undefined ? undefined : still.byId.get(parentId);
  }
  return null;
}

/** The elements that hang in each part, in story order; the key of the frame itself is ''. */
function elementsByHolder(still: Still): Map<string, Element[]> {
  const held = new Map<string, Element[]>();
  for (const element of still.elements) {
    if (!still.boxes.has(element.id)) continue;
    const key = holderKey(holderOf(still, element));
    held.set(key, [...(held.get(key) ?? []), element]);
  }
  return held;
}

const holderKey = (ref: FramePartRef | null): string => (ref === null ? '' : `${ref.kind}:${ref.id}`);

/** Elements in the order of an area's `ids`, then the others as they came. */
function inListedOrder(elements: readonly Element[], ids: readonly string[]): Element[] {
  const listed = [...new Set(ids)].flatMap((id) => elements.find((element) => element.id === id) ?? []);
  return [...listed, ...elements.filter(({ id }) => !ids.includes(id))];
}

/** The parts of a key frame: areas with what they hold, then the elements directly under the frame. [] for a frame the project does not have, and for one that the speaker fills. */
export function frameParts(side: FramePartsSide, frameId: string): FramePart[] {
  const snapshot = side.project.story.snapshots.find(({ id }) => id === frameId);
  if (snapshot === undefined || isSpeakerOnly(snapshot)) return [];
  const still = stillOf(side, snapshot);
  const held = elementsByHolder(still);
  const elementPart = (element: Element): FramePart[] => {
    const box = still.boxes.get(element.id);
    if (box === undefined) return [];
    const ref: FramePartRef = { kind: 'element', id: element.id };
    return [{ ...ref, name: elementName(still, element), box, children: (held.get(holderKey(ref)) ?? []).flatMap(elementPart) }];
  };
  const areaPart = ({ area, box }: Still['areas'][number]): FramePart => {
    const ref: FramePartRef = { kind: 'area', id: area.name };
    const inner = still.areas.filter((one) => one.area.parent === area.name).map(areaPart);
    const elements = inListedOrder(held.get(holderKey(ref)) ?? [], area.ids ?? []).flatMap(elementPart);
    return { ...ref, name: idWords(area.name), box, children: [...inner, ...elements] };
  };
  const outer = still.areas.filter(({ area }) => area.parent === undefined).map(areaPart);
  return [...outer, ...(held.get('') ?? []).flatMap(elementPart)];
}

/** Whether two parts are the same one; also when both are none. */
export function isSamePart(a: FramePartRef | null, b: FramePartRef | null): boolean {
  return a === null || b === null ? a === b : a.kind === b.kind && a.id === b.id;
}

/** From the root to the part itself; [] when it is not in the tree. */
export function partPath(parts: readonly FramePart[], ref: FramePartRef): FramePart[] {
  for (const part of parts) {
    if (isSamePart(part, ref)) return [part];
    const inner = partPath(part.children, ref);
    if (inner.length > 0) return [part, ...inner];
  }
  return [];
}

/** The part one level out; null at a root and for a part that is not in the tree. */
export function outerPart(parts: readonly FramePart[], ref: FramePartRef): FramePart | null {
  return partPath(parts, ref).at(-2) ?? null;
}

const isUnder = ({ box }: FramePart, { x, y }: Point): boolean => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;

/** The elements under a point that share a level. An area, or an element beside the point, gives its place to what it holds. */
const levelAt = (parts: readonly FramePart[], point: Point): FramePart[] =>
  parts.flatMap((part) => (part.kind === 'element' && isUnder(part, point) ? [part] : levelAt(part.children, point)));

/** The smallest first; of the same size one that holds parts first, then the later one. */
function reachOrder(level: readonly FramePart[]): FramePart[] {
  const size = ({ box }: FramePart): number => Math.round(box.width * box.height * SIZE_STEPS);
  const holds = ({ children }: FramePart): number => (children.length > 0 ? 1 : 0);
  return level
    .map((part, index) => ({ part, index }))
    .sort((a, b) => size(a.part) - size(b.part) || holds(b.part) - holds(a.part) || b.index - a.index)
    .map(({ part }) => part);
}

const elementsAt = (parts: readonly FramePart[], point: Point): FramePart[] =>
  reachOrder(levelAt(parts, point)).flatMap((part) => [part, ...elementsAt(part.children, point)]);

function innermostArea(parts: readonly FramePart[], point: Point): FramePart | null {
  const area = parts.find((part) => part.kind === 'area' && isUnder(part, point));
  return area === undefined ? null : (innermostArea(area.children, point) ?? area);
}

/** What a click can reach at a point (shares of the view), in the order repeated clicks reach it: the elements under it, else the innermost area. */
export function partsAt(parts: readonly FramePart[], point: Point): FramePart[] {
  const elements = elementsAt(parts, point);
  if (elements.length > 0) return elements;
  const area = innermostArea(parts, point);
  return area === null ? [] : [area];
}

/** The part a click at a point selects: the first it reaches, or the next one when `selected` is reached there; the last stays selected. */
export function clickedPart(parts: readonly FramePart[], point: Point, selected: FramePartRef | null): FramePart | null {
  const reach = partsAt(parts, point);
  const at = reach.findIndex((part) => isSamePart(part, selected));
  return reach[Math.min(at + 1, reach.length - 1)] ?? null;
}

/** The ids of the elements around one, nearest first. */
function ancestorIds(elements: readonly Element[], element: Element): string[] {
  const ids: string[] = [];
  let parentId = element.parentId;
  while (parentId !== undefined && !ids.includes(parentId)) {
    ids.push(parentId);
    const outer: string = parentId;
    parentId = elements.find(({ id }) => id === outer)?.parentId;
  }
  return ids;
}

/** A part in words for the model, with only ids the model wrote. */
export function partInAnswer(project: Project, part: FramePartRef): string {
  if (part.kind === 'area') return `area "${part.id}"`;
  const { elements } = project.story;
  // The engine numbers a text whose words change between pictures; the model knows the first one.
  const base = elements.find((each) => each.id !== part.id && showsElement(part.id, each));
  const element = base ?? elements.find(({ id }) => id === part.id);
  if (element === undefined) return `element "${part.id}"`;
  const { id, template } = element;
  const outer = ancestorIds(elements, element);
  const maker = outer.find((each) => id.startsWith(`${each}${ID_MARK}`));
  if (template !== undefined) {
    // A copy inside another copy got its id from that one: it is called by its place in it, below.
    if (template.part === undefined && maker === undefined) return `element "${id}" (a copy of the template "${template.id}")`;
    const copyId = templateCopyId(element);
    if (template.part !== undefined && copyId !== undefined) return `part "${template.part}" of element "${copyId}" (template "${template.id}")`;
  }
  if (maker !== undefined) return `part "${id.slice(maker.length + ID_MARK.length)}" of element "${maker}"`;
  return outer[0] === undefined ? `element "${id}"` : `element "${id}" inside element "${outer[0]}"`;
}
