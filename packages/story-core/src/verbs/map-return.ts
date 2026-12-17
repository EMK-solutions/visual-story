import type { MapLook } from './map-look';
import { resolveWorldStates } from '../nesting';
import type { Element, ElementState, Snapshot } from '../types';

/**
 * Maps that come back after a region has left them. The region stays where it faded, such as
 * in a corner, so a map that only shows again would have a hole there, and the region would
 * fly in from the corner while its map appears. The engine does nothing of its own about
 * either: these helpers say which regions are away, and what the map looked like.
 */

const VISIBLE = 0.01;
type States = Readonly<Record<string, ElementState>>;

const shows = (states: States | undefined, id: string | undefined): boolean => id !== undefined && (states?.[id]?.opacity ?? 0) > VISIBLE;

/** The maps on their own that show on a still. */
export const mapsShown = (elements: readonly Element[], states: States): string[] => elements.filter(({ id, parentId, content }) => content.kind === 'map' && parentId === undefined && shows(states, id)).map(({ id }) => id);

/** These elements and everything inside them. */
export function withParts(elements: readonly Element[], ids: readonly string[]): ReadonlySet<string> {
  const found = new Set(ids);
  let size = 0;
  while (found.size > size) {
    size = found.size;
    for (const { id, parentId } of elements) if (parentId !== undefined && found.has(parentId)) found.add(id);
  }
  return found;
}

const without = (states: States, ids: ReadonlySet<string>): Record<string, ElementState> => Object.fromEntries(Object.entries(states).filter(([id]) => !ids.has(id)));
const isAway = (state: ElementState | undefined): boolean => state?.detached === true && state.opacity <= VISIBLE;

/**
 * The new states without the regions that are hidden and off a map which shows: the still then
 * lays them out in their places, and the map is whole. `before`: the still that is left. Only for
 * a map that comes in, or a region that stood off it already, such as in a corner. One that a
 * step takes off a map on screen is gone on purpose.
 */
export function withWholeMaps(elements: readonly Element[], states: Record<string, ElementState>, before: States): Record<string, ElementState> {
  const away = elements.filter(({ id, parentId, content }) => content.kind === 'map-region' && isAway(states[id]) && shows(states, parentId) && (!shows(before, parentId) || (shows(before, id) && before[id]?.detached === true)));
  return away.length === 0 ? states : without(states, withParts(elements, away.map(({ id }) => id)));
}

/** Regions that show off their map on a still, such as in a corner. */
export const regionsAlone = (elements: readonly Element[], states: States): string[] => elements.filter(({ id, content }) => content.kind === 'map-region' && states[id]?.detached === true && shows(states, id)).map(({ id }) => id);

export const isSamePlace = (one: ElementState, other: ElementState): boolean => (['x', 'y', 'width', 'height'] as const).every((side) => Math.abs(one[side] - other[side]) < VISIBLE);

export interface MapsComing {
  /** Maps that the new still shows and the one before does not. */
  maps: string[];
  /** Regions that come back off their map, and are hidden in another place now. */
  alone: string[];
  /** Regions of the maps that are hidden in another place, or have none on the hidden map, and those in `alone`, all with their labels. */
  away: ReadonlySet<string>;
  /** Everything that comes, with its parts. Not the regions that show on their own now: they go to the map by themselves. */
  coming: ReadonlySet<string>;
}

/** What comes back with the maps of a new still. Undefined when nothing of it is away. `alone`: the regions that this still shows off their map. */
export function mapsComing(elements: readonly Element[], before: States, next: States, alone: readonly string[] = []): MapsComing | undefined {
  const maps = mapsShown(elements, next).filter((id) => !shows(before, id));
  const regions = elements.filter(({ id, parentId, content }) => content.kind === 'map-region' && parentId !== undefined && maps.includes(parentId) && (before[id] ? before[id].detached === true : before[parentId] !== undefined));
  const world = alone.length === 0 ? {} : resolveWorldStates(elements, before);
  const returning = alone.filter((id) => {
    const [was, is] = [before[id], next[id]];
    // Without a place now it would come out of its map, which waits hidden with all its regions.
    if (!was) return maps.includes(elements.find((each) => each.id === id)?.parentId ?? '');
    return is !== undefined && !shows(world, id) && !(was.detached && isSamePlace(was, is));
  });
  const away = withParts(elements, [...regions.map(({ id }) => id).filter((id) => !shows(before, id) && !regionsAlone(elements, next).includes(id)), ...returning]);
  if (away.size === 0) return undefined;
  const staying = withParts(elements, [...regions.map(({ id }) => id).filter((id) => shows(before, id)), ...alone.filter((id) => !returning.includes(id))]);
  return { maps, alone: returning, away, coming: new Set([...withParts(elements, [...maps, ...returning])].filter((id) => !staying.has(id))) };
}

/**
 * The states of a still with the regions of a hidden map at full strength, where the map shows on
 * the still at the other end of a move: the map hides them. Were they hidden too, they would come
 * and go slower than their map, and other land would shine through.
 */
export function asOneWithMaps(elements: readonly Element[], states: Record<string, ElementState>, other: States): Record<string, ElementState> {
  const faded = elements.filter(({ id, parentId, content }) => {
    const state = states[id];
    return content.kind === 'map-region' && parentId !== undefined && state !== undefined && !state.detached && state.opacity < 1 && states[parentId] !== undefined && !shows(states, parentId) && shows(other, parentId);
  });
  return faded.length === 0 ? states : { ...states, ...Object.fromEntries(faded.map(({ id }) => [id, { ...(states[id] as ElementState), opacity: 1 }])) };
}

/**
 * The states of a still with the coming looks of these maps, which are hidden there, so that no
 * colour runs while they appear. Only for maps that no move into that still shows either.
 */
export function withComingLooks(elements: readonly Element[], states: Record<string, ElementState>, maps: readonly string[], looks: Readonly<Record<string, MapLook>>): Record<string, ElementState> {
  const changed = [...withParts(elements, maps)].flatMap((id): Array<[string, ElementState]> => {
    const [state, { highlight, dim } = {}] = [states[id], looks[id]];
    if (!state || state.detached) return [];
    const isNew = (highlight !== undefined && highlight !== state.highlight) || (dim !== undefined && dim !== state.dim);
    return isNew ? [[id, { ...state, ...(highlight === undefined ? {} : { highlight }), ...(dim === undefined ? {} : { dim }) }]] : [];
  });
  return changed.length === 0 ? states : { ...states, ...Object.fromEntries(changed) };
}

/**
 * A still without the regions that stand hidden off their hidden map, where the still the camera
 * leaves has them on it: they are on the hidden map too. Else they would fly to a corner while
 * their map goes. The still itself when there are none.
 */
export function withRegionsBack(elements: readonly Element[], still: Snapshot, from: States): Snapshot {
  const regions = elements.filter(({ id, parentId, content }) => content.kind === 'map-region' && isAway(still.states[id]) && !shows(still.states, parentId) && shows(from, parentId) && from[id]?.detached !== true);
  if (regions.length === 0) return still;
  const parts = withParts(elements, regions.map(({ id }) => id));
  const onMap = regions.flatMap(({ id, parentId }): Array<[string, ElementState]> => {
    const { raise: _raise, ...state } = from[id] ?? ({} as ElementState);
    return from[id] && still.states[parentId as string] ? [[id, { ...state, opacity: 1 }]] : [];
  });
  return { ...still, states: { ...without(still.states, parts), ...Object.fromEntries(onMap) } };
}

/** What waits on a still, and what is faint there until a step changes it. */
export interface Waiting {
  held: ReadonlySet<string>;
  faint: Readonly<Record<string, number>>;
}

export interface MapsBefore extends Waiting {
  /** Regions, markers and labels in their places. */
  inside: Record<string, ElementState>;
  looks: Record<string, MapLook>;
  /** The maps hidden in their places: they wait there when they are not on the still before, so that each fades in as one. */
  park: Record<string, ElementState>;
}

/** Maps, and the regions that showed off theirs, as they were in an earlier picture, with the looks of their parts, also when pictures without them came in between. `now` and `then`: what waits now, and what did in that picture. */
export function mapsAsBefore(elements: readonly Element[], maps: readonly string[], { states }: Pick<Snapshot, 'states'>, now: Waiting, then: Waiting): MapsBefore {
  const on = withParts(elements, [...maps, ...regionsAlone(elements, states)]);
  const parts = Object.entries(states).filter(([id]) => on.has(id));
  const held = new Set([...[...now.held].filter((id) => !on.has(id)), ...[...then.held].filter((id) => on.has(id))]);
  const lookOf = (id: string, { highlight, dim, tilt, raise, opacity }: ElementState): MapLook | undefined => (highlight !== undefined ? { highlight, raise: raise ?? 0 } : dim !== undefined ? { dim, tilt: tilt ?? 0 } : held.has(id) ? undefined : { opacity });
  return {
    held,
    faint: Object.fromEntries([...Object.entries(now.faint).filter(([id]) => !on.has(id)), ...Object.entries(then.faint).filter(([id]) => on.has(id))]),
    inside: Object.fromEntries(parts.filter(([id, { detached }]) => !maps.includes(id) && detached !== true)),
    looks: Object.fromEntries(parts.flatMap(([id, state]): Array<[string, MapLook]> => {
      const look = lookOf(id, state);
      return look ? [[id, look]] : [];
    })),
    park: Object.fromEntries(maps.flatMap((id) => (states[id] ? [[id, { ...states[id], opacity: 0 }]] : []))),
  };
}
