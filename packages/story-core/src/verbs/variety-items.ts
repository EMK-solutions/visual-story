import { isStrokeContent } from '../kinds';
import { BACKDROPS } from '../lint';
import { seenFrame } from '../maps/tilt';
import { childrenOf } from '../nesting';
import { stateAt } from '../timeline';
import type { Camera, Element, ElementFrameState, Project, Snapshot } from '../types';

/** An element counts as seen from this opacity on. */
export const SEEN_OPACITY = 0.3;
/** ... and when at least this share of its box lies inside the camera window. */
const SEEN_SHARE = 0.25;
/** An item whose opacity is below this is dimmed: the faint look of `others: dim` is 0.4. */
const DIMMED_OPACITY = 0.7;
/** The title band of a picture is the top of the camera window: `place` puts it at 7% to 23%. A title lies fully above this share. */
const TITLE_BAND = 0.25;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One thing a viewer sees as a piece of the picture, at one moment. */
export interface VarietyItem {
  id: string;
  kind: string;
  tone?: string;
  /** Its box in the world, not cut by the camera. */
  box: Box;
  /** Its area inside the camera window, as a share of the window. */
  share: number;
  /** The part of its box inside the window. */
  seen: Box;
  opacity: number;
  isDimmed: boolean;
}

/** The picture at one moment: the camera, what stands in it, and every element's state. */
export interface VarietySample {
  seconds: number;
  camera: Camera;
  items: VarietyItem[];
  states: ReadonlyMap<string, ElementFrameState>;
  /** Parts that stand off their composite in the still that is held. The boxes of a frame are in the world and no longer tell. */
  detached: ReadonlySet<string>;
}

function inside(box: Box, camera: Box): Box | null {
  const x = Math.max(box.x, camera.x);
  const y = Math.max(box.y, camera.y);
  const width = Math.min(box.x + box.width, camera.x + camera.width) - x;
  const height = Math.min(box.y + box.height, camera.y + camera.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

const areaOf = ({ width, height }: Box): number => width * height;

/** Whether an element is seen: opaque enough, with at least a quarter of its box in the window. */
function isSeen(state: ElementFrameState | undefined, camera: Camera): boolean {
  if (!state || state.opacity < SEEN_OPACITY || areaOf(state) <= 0) return false;
  const part = inside(state, camera);
  return part !== null && areaOf(part) >= SEEN_SHARE * areaOf(state);
}

/** What counts as a thing of its own: not a stroke, a legend, a line or a backdrop. A map is a backdrop that counts, and so is a shape, such as a bar or a dot, unless it lies behind other items (`withoutPanels`). */
const isStandalone = ({ content }: Element): boolean => {
  if (isStrokeContent(content) || content.kind === 'legend') return false;
  return content.kind === 'shape' ? content.shape !== 'line' : content.kind === 'map' || !BACKDROPS.has(content.kind);
};

interface Reader {
  elements: ReadonlyMap<string, Element>;
  all: readonly Element[];
  states: ReadonlyMap<string, ElementFrameState>;
  detached: ReadonlySet<string>;
  camera: Camera;
}

const seenIn = (read: Reader, id: string): boolean => isSeen(read.states.get(id), read.camera);

/** Parts of a composite that stand off it: they have their own place in the world. */
const detachedParts = (read: Reader, parentId: string): Element[] => childrenOf(read.all, parentId).filter((part) => read.detached.has(part.id));

/**
 * The ids a composite stands for. A group gives its seen children other than its title and
 * icon (a group with none is one item itself), a list its seen rows, a card itself, and a map
 * itself and its lit regions and markers. Parts that stand off their composite are items too.
 */
function expand(read: Reader, element: Element): string[] {
  const { content } = element;
  if (!isStandalone(element)) return [];
  const off = detachedParts(read, element.id).flatMap((part) => expand(read, part));
  if (!seenIn(read, element.id)) return off;
  if (content.kind === 'group' || content.kind === 'list') {
    const labels = new Set([content.titleId, content.kind === 'group' ? content.iconId : undefined]);
    const rows = childrenOf(read.all, element.id).filter(({ id }) => !labels.has(id) && !read.detached.has(id) && seenIn(read, id));
    const parts = rows.flatMap((row) => expand(read, row));
    return [...(parts.length > 0 || content.kind === 'list' ? parts : [element.id]), ...off];
  }
  if (content.kind === 'map') return [element.id, ...lit(read, element.id), ...off];
  return [element.id, ...off];
}

/** The regions and markers of a map that are lit (highlight above 0) and seen. */
function lit(read: Reader, mapId: string): string[] {
  return childrenOf(read.all, mapId)
    .filter(({ id, content }) => (content.kind === 'map-region' || content.kind === 'marker') && (read.states.get(id)?.highlight ?? 0) > 0 && seenIn(read, id))
    .map(({ id }) => id);
}

function itemOf(read: Reader, id: string): VarietyItem | null {
  const [element, state] = [read.elements.get(id), read.states.get(id)];
  const seen = state ? inside(state, read.camera) : null;
  if (!element || !state || !seen) return null;
  const { width, height } = read.camera;
  return {
    id,
    kind: element.content.kind,
    ...(element.tone ? { tone: element.tone } : {}),
    box: { x: state.x, y: state.y, width: state.width, height: state.height },
    share: areaOf(seen) / (width * height),
    seen,
    opacity: state.opacity,
    isDimmed: state.opacity < DIMMED_OPACITY || (state.dim ?? 0) > 0.5,
  };
}

/**
 * Titles are not items. The `place` verb marks none on the element: it puts the title of a
 * picture in a band at the top of the window (7% to 23%), as a text with or without the style
 * `title`. So a title is a text that lies fully in the top quarter of the window. Texts lower
 * down are items. A picture that holds nothing but titles keeps them.
 */
function withoutTitles(read: Reader, items: VarietyItem[]): VarietyItem[] {
  const limit = read.camera.y + read.camera.height * TITLE_BAND;
  const isTitle = ({ id, box }: VarietyItem): boolean => {
    const { content } = read.elements.get(id) ?? { content: null };
    return content?.kind === 'text' && box.y + box.height <= limit;
  };
  const rest = items.filter((item) => !isTitle(item));
  return rest.length > 0 ? rest : items;
}

/** A shape with the middle of this many other items on it is a panel behind them, no item. */
const PANEL_ITEMS = 2;

function withoutPanels(items: VarietyItem[]): VarietyItem[] {
  const holds = ({ box }: VarietyItem, other: VarietyItem): boolean => {
    const [x, y] = [other.box.x + other.box.width / 2, other.box.y + other.box.height / 2];
    return x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height && areaOf(other.box) < areaOf(box);
  };
  return items.filter((item) => item.kind !== 'shape' || items.filter((other) => other !== item && holds(item, other)).length < PANEL_ITEMS);
}

/** The picture a viewer sees at `seconds`: items in the camera window, in story order. `held`: the still that is held then, if any. */
export function sampleAt(project: Project, seconds: number, held?: Snapshot): VarietySample {
  const frame = seenFrame(project, stateAt(project, seconds));
  const read: Reader = {
    elements: new Map(project.story.elements.map((element) => [element.id, element])),
    all: project.story.elements,
    states: new Map(frame.elements.map((state) => [state.elementId, state])),
    detached: new Set(Object.entries(held?.states ?? {}).flatMap(([id, state]) => (state.detached === true ? [id] : []))),
    camera: frame.camera,
  };
  const ids = new Set(project.story.elements.filter(({ parentId }) => parentId === undefined).flatMap((element) => expand(read, element)));
  const items = [...ids].flatMap((id) => itemOf(read, id) ?? []);
  return { seconds, camera: frame.camera, items: withoutTitles(read, withoutPanels(items)), states: read.states, detached: read.detached };
}

export { areaOf };
