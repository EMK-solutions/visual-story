import type { Camera, Element, ElementState } from '../types';
import { mapsUnder } from '../maps/stack';
import { viewOfMap } from '../maps/half';
import { TILT } from '../maps/tilt';
import { mapsShown } from './map-return';

/**
 * How maps, their regions and markers, and the labels of both look on a still. A look is read
 * from the still before, so every verb keeps the map as it is, and `back` and `return` go on
 * from the still they show. What is fainter than usual until a step changes it is in
 * `StoryDraft.faint`, as an opacity alone does not say why it is so.
 */
export interface MapLook {
  /** Of a region or a marker. */
  highlight?: number;
  /** Of a map. */
  dim?: number;
  /** Of a map on its own, in degrees. */
  tilt?: number;
  /** Of a region in its place on a tilted map: how high it stands. */
  raise?: number;
  /** Of a region that the camera is close to, where the rest of the map does not tell (`ElementState.closeUp`). */
  closeUp?: true;
  /** Of a region, a marker or a label of one. */
  opacity?: number;
}

const VISIBLE = 0.01;

/** A map at least this share of the view's width fills it. */
const FILLS_FROM = 0.9;

type Rect = Pick<ElementState, 'x' | 'y' | 'width' | 'height' | 'half'>;

/** Whether a map fills the view, or its half of it: about as wide as it or wider, with the middle of the view on it. Only such a map can be tipped back. */
function fillsView(map: Rect, camera: Camera): boolean {
  const view = viewOfMap(camera, map.half);
  const [x, y] = [view.x + view.width / 2, view.y + view.height / 2];
  return map.width >= view.width * FILLS_FROM && x >= map.x && x <= map.x + map.width && y >= map.y && y <= map.y + map.height;
}

/** A map among these that does not fill the view. One that lies on another of them need not: the one under it does. */
export function smallMap(elements: readonly Element[], states: Readonly<Record<string, ElementState>>, maps: readonly string[], camera: Camera): string | undefined {
  return maps.find((id) => !mapsUnder(elements, id).some((under) => maps.includes(under)) && !fillsView(states[id] as ElementState, camera));
}

/** The tilt of the new still: one picture has one, that of its maps. 0 when one of them does not fill the view any more, such as one that `place` made small: it lies flat there, and straightens on its way. */
function sharedTilt(elements: readonly Element[], states: Readonly<Record<string, ElementState>>, looks: Readonly<Record<string, MapLook>>, camera: Camera): number {
  const shown = mapsShown(elements, states);
  const tilt = Math.max(0, ...shown.map((id) => looks[id]?.tilt ?? 0));
  return tilt > 0 && smallMap(elements, states, shown, camera) === undefined ? tilt : 0;
}

/** Ids of the labels of every region. */
function labelIds(elements: readonly Element[]): ReadonlySet<string> {
  const regions = new Set(elements.filter(({ content }) => content.kind === 'map-region').map(({ id }) => id));
  return new Set(elements.filter(({ parentId }) => parentId != null && regions.has(parentId)).map(({ id }) => id));
}

/** Ids of the markers, and of their labels. */
const markerPartIds = (elements: readonly Element[]): ReadonlySet<string | undefined> =>
  new Set(elements.flatMap(({ id, content }) => (content.kind === 'marker' ? [id, content.nameId, content.figureId] : [])));

/** The looks with more looks over them, per element and field. */
export function mergedLooks(...all: ReadonlyArray<Readonly<Record<string, MapLook>>>): Record<string, MapLook> {
  return all.reduce<Record<string, MapLook>>((merged, looks) => ({ ...merged, ...Object.fromEntries(Object.entries(looks).map(([id, look]) => [id, { ...merged[id], ...look }])) }), {});
}

/**
 * The opacity of what is faint on a still. Nothing for what the still before does not have
 * (a map that comes back is normal again), or for what waits to be shown.
 */
export function faintLooks(faint: Readonly<Record<string, number>>, previous: Readonly<Record<string, ElementState>> | undefined, held: ReadonlySet<string>): Record<string, MapLook> {
  return Object.fromEntries(Object.entries(faint).flatMap(([id, opacity]) => (previous?.[id] && !held.has(id) ? [[id, { opacity }]] : [])));
}

/**
 * The states with their looks. Every region and marker has a `highlight` and every map a
 * `dim` (0 unless `looks` says otherwise), so a player can always read them. Only what is
 * in place on its map takes an opacity; all other elements are left alone. A `tilt` is
 * stored only on a map that shows and fills the view of `camera`, and only above 0. A `raise`
 * is stored only on a lit region in its place on such a map, tipped back far enough: else it is dropped.
 */
export function withLooks(
  elements: readonly Element[],
  states: Record<string, ElementState>,
  looks: Readonly<Record<string, MapLook>>,
  camera: Camera,
): Record<string, ElementState> {
  if (!elements.some(({ content }) => content.kind === 'map' || content.kind === 'map-region')) return states;
  const labels = labelIds(elements);
  const markerParts = markerPartIds(elements);
  const tilt = sharedTilt(elements, states, looks, camera);
  const next = { ...states };
  const tipped = new Set(tilt < TILT.leastToRaise ? [] : mapsShown(elements, states));
  const canRise = ({ detached }: ElementState, look: MapLook | undefined, mapId: string | undefined): boolean => (look?.raise ?? 0) > 0 && (look?.highlight ?? 0) > 0 && detached !== true && mapId !== undefined && tipped.has(mapId);
  for (const { id, parentId, content } of elements) {
    const given = states[id];
    if (!given) continue;
    const { tilt: _tilt, raise: _raise, ...state } = given;
    const look = looks[id];
    const takesOpacity = content.kind === 'map-region' || labels.has(id) || markerParts.has(id);
    const seen = look?.opacity !== undefined && takesOpacity && !state.detached ? { ...state, opacity: look.opacity } : state;
    if (content.kind === 'marker') next[id] = { ...seen, highlight: look?.highlight ?? 0 };
    else if (content.kind === 'map-region') next[id] = { ...seen, highlight: look?.highlight ?? 0, ...(canRise(state, look, parentId) ? { raise: look?.raise as number } : {}), ...(look?.closeUp ? { closeUp: true } : {}) };
    else if (content.kind === 'map') next[id] = { ...state, dim: look?.dim ?? 0, ...(tilt > 0 && parentId == null && state.opacity > VISIBLE ? { tilt } : {}) };
    else next[id] = seen;
  }
  return next;
}

/**
 * What is held when a still brings in a map that the still before does not have. Its
 * regions are quiet, and a quiet region shows no label, so labels that showed before the
 * map left wait again until a step asks for them. So do its markers. `states`: the new still, as a verb gives it.
 */
export function withQuietLabels(
  elements: readonly Element[],
  states: Readonly<Record<string, ElementState>>,
  previous: Readonly<Record<string, ElementState>> | undefined,
  held: ReadonlySet<string>,
): ReadonlySet<string> {
  const entering = new Set(elements.filter(({ id, parentId, content }) => content.kind === 'map-region' && parentId != null && states[parentId] && !previous?.[id]).map(({ id }) => id));
  const isNew = (id: string): boolean => !states[id] && !held.has(id);
  const shown = elements.filter(({ id, parentId }) => parentId != null && entering.has(parentId) && isNew(id)).map(({ id }) => id);
  const markers = elements.flatMap(({ id, parentId, content }) => (content.kind === 'marker' && parentId != null && states[parentId] && !previous?.[id] ? [id, content.nameId, content.figureId].filter((each) => each !== undefined).filter(isNew) : []));
  return shown.length + markers.length === 0 ? held : new Set([...held, ...shown, ...markers]);
}

/** The looks of the still before. A held or hidden label has none: whether it shows is up to `held`. */
export function carriedLooks(
  elements: readonly Element[],
  previous: Readonly<Record<string, ElementState>> | undefined,
  held: ReadonlySet<string>,
): Record<string, MapLook> {
  if (!previous) return {};
  const labels = labelIds(elements);
  return Object.fromEntries(
    elements.flatMap(({ id, content }): Array<[string, MapLook]> => {
      const state = previous[id];
      if (!state) return [];
      if (content.kind === 'map-region' || content.kind === 'marker') return [[id, { highlight: state.highlight ?? 0, ...(state.raise ? { raise: state.raise } : {}) }]];
      // A map that comes back after it was hidden lies flat, unless the step says otherwise.
      if (content.kind === 'map') return [[id, { dim: state.dim ?? 0, ...(state.tilt && state.opacity > VISIBLE ? { tilt: state.tilt } : {}) }]];
      return labels.has(id) && !held.has(id) && state.opacity > VISIBLE ? [[id, { opacity: state.opacity }]] : [];
    }),
  );
}
