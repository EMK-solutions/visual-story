import type { CompactPanels } from './design-faults';
import { KEEP_CLEAR_LIMITS, type PlainBox } from './keep-clear-parts';
import { unitEdge } from './panel-size';
import { stretchAxes } from '../child-stretch';
import { isLandscape } from '../staging/boxes';
import { viewOf } from '../staging/viewport';
import type { Element, Frame, Project, Snapshot } from '../types';

/** What to do about a thing under a speaker in a corner (RS P5): every advice was tried by following it. */

export type Corner = 'bottom-left' | 'bottom-right';

/** One place under the speaker in one picture. */
export interface Place {
  project: Project;
  snapshot: Snapshot;
  corner: Corner;
  box: PlainBox;
}

/** What only the assembly of an answer knows of its panels: the units each was written in, and those a picture draws in the compact look. */
export interface PanelUnits {
  units: ReadonlyMap<string, { width: number; height: number }>;
  compact: CompactPanels;
}
export const NO_PANEL_UNITS: PanelUnits = { units: new Map(), compact: new Map() };

/** A covered element as the advice needs it. Boxes in pixels as seen. */
export interface Covered {
  element: Element;
  /** What is seen of it, and its parent's box. */
  box: PlainBox;
  parent?: PlainBox;
  /** An area placed it or something above it. */
  isInArea: boolean;
  isLarge: boolean;
}

/** Most ids in one line. */
export const MAX_IDS = 5;

/** At most `most` of them, then how many more. */
export const listed = (items: readonly string[], most: number): string => `${items.slice(0, most).join(', ')}${items.length > most ? ` and ${items.length - most} more` : ''}`;
export const quoted = (texts: readonly string[]): string[] => texts.map((text) => `"${text}"`);

/** A grid with an empty cell under the speaker. */
export function cornerGrid(corner: Corner, frame: Frame): string {
  if (!isLandscape(frame)) return '"template": ["header", "main", "."], "rows": ["auto", "1fr", "38%"]';
  return corner === 'bottom-left' ? '"template": ["header header", ". main"], "columns": ["30%", "1fr"]' : '"template": ["header header", "main ."], "columns": ["1fr", "30%"]';
}

/** The empty cell that keeps areas out of the corner. */
export const cellAdvice = ({ corner, project }: Place): string =>
  ` Give that corner an empty cell, ".", so that every area, a footer too, ends beside it or above it, such as ${cornerGrid(corner, project.frame)}.`;

/** What to do with a scene a camera looks around in. */
export const CAMERA_ADVICE = 'Aim the camera so that they stand beside or above the speaker, or out of the view, and keep what this picture is about in view';

const besideWords = (corner: Corner, at: number): string => `${corner === 'bottom-left' ? 'right' : 'left'} of x ${at}`;

/** The edges to stay beyond, in pixels as seen. */
const edgesOf = ({ corner, box }: Place): { side: number; top: number } => ({
  side: corner === 'bottom-left' ? box.x + box.width + KEEP_CLEAR_LIMITS.gap : box.x - KEEP_CLEAR_LIMITS.gap,
  top: box.y - KEEP_CLEAR_LIMITS.gap,
});

/** The same edges in world units, through the picture's camera. */
function worldEdges(place: Place): string {
  const { viewport, camera } = viewOf(place.project, place.snapshot);
  const perPixel = camera.width / viewport.width;
  const { side, top } = edgesOf(place);
  return `${besideWords(place.corner, Math.round(camera.x + side * perPixel))} or above y ${Math.round(camera.y + top * perPixel)}`;
}

/** Where a child of a panel may stand, in the panel's units; '' when no room is left in it, null when its units are not known. */
function edgesInPanel(place: Place, { element, box, parent }: Covered, { units, compact }: PanelUnits): string | null {
  const id = element.parentId ?? '';
  const size = units.get(id);
  if (size === undefined || parent === undefined) return null;
  // The compact look places the parts of a panel itself.
  if (compact.get(place.snapshot.id)?.has(id)) return '';
  const children = place.project.story.elements.filter((other) => other.parentId === id);
  const { side, top } = edgesOf(place);
  const axisOf = (key: 'width' | 'height') => ({ length: size[key], paper: parent[key], scale: Math.min(parent.width / size.width, parent.height / size.height), centred: !children.some((child) => stretchAxes(child)[key]) });
  const [across, down] = [axisOf('width'), axisOf('height')];
  const [wide, high] = [box.width / across.scale, box.height / down.scale];
  const isLeft = place.corner === 'bottom-left';
  const x = unitEdge(side - parent.x, across, isLeft ? 'least' : 'most');
  const y = unitEdge(top - parent.y, down, 'most');
  return [
    ...(x !== undefined && (isLeft ? x + wide <= size.width : x >= wide) ? [besideWords(place.corner, x)] : []),
    ...(y !== undefined && y >= high ? [`above y ${y}`] : []),
  ].join(' or ');
}

/** A part of a panel that itself may stay: the box of a part is written in the panel's units. */
function partAdvice(place: Place, covered: Covered, panels: PanelUnits): string {
  const { id, parentId = '' } = covered.element;
  const edges = edgesInPanel(place, covered, panels);
  if (edges === '') return ` "${id}" lies on "${parentId}", which has no room for it beside or above the speaker: move "${parentId}".`;
  const inside = edges === null ? 'until it is seen beside or above the speaker' : `to a box ${edges} (in the units of "${parentId}")`;
  return ` "${id}" lies on "${parentId}": move it inside "${parentId}" ${inside}, or move "${parentId}".`;
}

/**
 * Where one loose thing may stand in a picture with a header: beside the title, or in a tall picture, where that
 * leaves the title half of a narrow row, in a cell beside the speaker.
 */
function roomFor({ snapshot, project, corner }: Place, ids: readonly string[]): string {
  const header = (snapshot.areas ?? []).find(({ role, level }) => role === 'header' && level === 1);
  if (header === undefined || ids.length !== 1) return '';
  if (isLandscape(project.frame)) return `, such as the header row: "${header.name}": { "arrange": "row", "ids": [${quoted([...(header.ids ?? []), ...ids]).join(', ')}] }`;
  const last = corner === 'bottom-left' ? '. extra' : 'extra .';
  return `, such as a cell beside the speaker: "template": ["header header", "main main", "${last}"], "columns": ["1fr", "1fr"], "rows": ["auto", "1fr", "38%"], with "extra": { "arrange": "center", "ids": [${quoted(ids).join(', ')}], "size": 0.4 }`;
}

/** How to leave the place free: an empty cell for what stands in an area, another place in its panel for a part, an area or a box for the rest. */
export function advice(place: Place, covered: readonly Covered[], panels: PanelUnits): string {
  const parts = covered.filter(({ element }) => element.parentId !== undefined);
  const whole = covered.filter(({ element }) => element.parentId === undefined);
  const partLines = parts.slice(0, MAX_IDS).map((part) => partAdvice(place, part, panels));
  const inArea = covered.some(({ isInArea }) => isInArea) ? [cellAdvice(place)] : [];
  const loose = whole.filter(({ isInArea }) => !isInArea);
  if ((place.snapshot.areas ?? []).length === 0) {
    if (loose.length === 0) return partLines.join('');
    const boxes = `their boxes ${worldEdges(place)} (world units)`;
    // A drawing is a scene to look around in: moving its box moves all of it.
    const isScene = loose.some(({ element, isLarge }) => isLarge && element.content.kind === 'drawing');
    return [isScene ? ` ${CAMERA_ADVICE}. Or write ${boxes}.` : ` Write ${boxes}, or aim the camera so that they stand there or out of the view, or leave them out of this picture.`, ...partLines].join('');
  }
  const idsOf = (list: readonly Covered[]): string[] => list.map(({ element }) => element.id);
  const [large, small] = [idsOf(loose.filter(({ isLarge }) => isLarge)), idsOf(loose.filter(({ isLarge }) => !isLarge))];
  return [
    ...inArea,
    ...(small.length > 0 ? [` ${listed(quoted(small), MAX_IDS)}: no pin to a corner and no box by hand, but a place in an area that ends beside or above the speaker${roomFor(place, small)}.`] : []),
    ...(large.length > 0 ? [` ${listed(quoted(large), MAX_IDS)}: write a box ${worldEdges(place)} (world units).`] : []),
    ...partLines,
  ].join('');
}
