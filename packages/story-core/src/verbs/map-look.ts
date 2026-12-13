import type { Element, ElementState } from '../types';

/**
 * How maps, their regions and the labels of regions look on a still. A look is read from
 * the still before, so every verb keeps the map as it is, and `back` and `return` go on
 * from the still they show.
 */
export interface MapLook {
  /** Of a region. */
  highlight?: number;
  /** Of a map. */
  dim?: number;
  /** Of a label of a region. */
  opacity?: number;
}

const VISIBLE = 0.01;

/** Ids of the labels of every region. */
function labelIds(elements: readonly Element[]): ReadonlySet<string> {
  const regions = new Set(elements.filter(({ content }) => content.kind === 'region').map(({ id }) => id));
  return new Set(elements.filter(({ parentId }) => parentId != null && regions.has(parentId)).map(({ id }) => id));
}

/**
 * The states with their looks. Every region has a `highlight` and every map a `dim`
 * (0 unless `looks` says otherwise), so a player can always read them. Only labels that
 * are in place on their region take an opacity; all other elements are left alone.
 */
export function withLooks(
  elements: readonly Element[],
  states: Record<string, ElementState>,
  looks: Readonly<Record<string, MapLook>>,
): Record<string, ElementState> {
  if (!elements.some(({ content }) => content.kind === 'map' || content.kind === 'region')) return states;
  const labels = labelIds(elements);
  const next = { ...states };
  for (const { id, content } of elements) {
    const state = states[id];
    if (!state) continue;
    const look = looks[id];
    if (content.kind === 'region') next[id] = { ...state, highlight: look?.highlight ?? 0 };
    else if (content.kind === 'map') next[id] = { ...state, dim: look?.dim ?? 0 };
    else if (look?.opacity !== undefined && labels.has(id) && !state.detached) next[id] = { ...state, opacity: look.opacity };
  }
  return next;
}

/**
 * What is held when a still brings in a map that the still before does not have. Its
 * regions are quiet, and a quiet region shows no label, so labels that showed before the
 * map left wait again until a step asks for them. `states`: the new still, as a verb gives it.
 */
export function withQuietLabels(
  elements: readonly Element[],
  states: Readonly<Record<string, ElementState>>,
  previous: Readonly<Record<string, ElementState>> | undefined,
  held: ReadonlySet<string>,
): ReadonlySet<string> {
  const entering = new Set(elements.filter(({ id, parentId, content }) => content.kind === 'region' && parentId != null && states[parentId] && !previous?.[id]).map(({ id }) => id));
  const shown = elements.filter(({ id, parentId }) => parentId != null && entering.has(parentId) && !states[id] && !held.has(id));
  return shown.length === 0 ? held : new Set([...held, ...shown.map(({ id }) => id)]);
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
      if (content.kind === 'region') return [[id, { highlight: state.highlight ?? 0 }]];
      if (content.kind === 'map') return [[id, { dim: state.dim ?? 0 }]];
      return labels.has(id) && !held.has(id) && state.opacity > VISIBLE ? [[id, { opacity: state.opacity }]] : [];
    }),
  );
}
