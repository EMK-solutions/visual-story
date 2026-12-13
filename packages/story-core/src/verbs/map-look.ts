import type { Element, ElementState } from '../types';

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
  /** Of a region, a marker or a label of one. */
  opacity?: number;
}

const VISIBLE = 0.01;

/** Ids of the labels of every region. */
function labelIds(elements: readonly Element[]): ReadonlySet<string> {
  const regions = new Set(elements.filter(({ content }) => content.kind === 'region').map(({ id }) => id));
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
 * in place on its map takes an opacity; all other elements are left alone.
 */
export function withLooks(
  elements: readonly Element[],
  states: Record<string, ElementState>,
  looks: Readonly<Record<string, MapLook>>,
): Record<string, ElementState> {
  if (!elements.some(({ content }) => content.kind === 'map' || content.kind === 'region')) return states;
  const labels = labelIds(elements);
  const markerParts = markerPartIds(elements);
  const next = { ...states };
  for (const { id, content } of elements) {
    const state = states[id];
    if (!state) continue;
    const look = looks[id];
    const takesOpacity = content.kind === 'region' || labels.has(id) || markerParts.has(id);
    const seen = look?.opacity !== undefined && takesOpacity && !state.detached ? { ...state, opacity: look.opacity } : state;
    if (content.kind === 'region' || content.kind === 'marker') next[id] = { ...seen, highlight: look?.highlight ?? 0 };
    else if (content.kind === 'map') next[id] = { ...state, dim: look?.dim ?? 0 };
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
  const entering = new Set(elements.filter(({ id, parentId, content }) => content.kind === 'region' && parentId != null && states[parentId] && !previous?.[id]).map(({ id }) => id));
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
      if (content.kind === 'region' || content.kind === 'marker') return [[id, { highlight: state.highlight ?? 0 }]];
      if (content.kind === 'map') return [[id, { dim: state.dim ?? 0 }]];
      return labels.has(id) && !held.has(id) && state.opacity > VISIBLE ? [[id, { opacity: state.opacity }]] : [];
    }),
  );
}
