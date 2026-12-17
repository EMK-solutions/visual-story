import { MAP_IDS, getMap, splitRegionRef } from '../maps';
import { MAP_CLOSE } from '../maps/colors';
import { mapsUnder } from '../maps/stack';
import { pictureTilt } from '../maps/tilt';
import type { MapPlace } from '../maps/types';
import { childrenOf, resolveWorldStates } from '../nesting';
import type { Camera, Element, ElementState, Frame, TimingWindow } from '../types';
import { MAX_MAP_ZOOM, type Box } from './arrange';
import { commitStill, fullStates, isLeaning, requireElement, requireStill, withView, type StoryDraft } from './builder';
import { FADE_WHILE_LEAVING, stillTitle } from './common';
import { markersOn } from './highlight-markers';
import type { MapLook } from './map-look';
import { halfNow, mapInHalf } from './map-side';
import { besidesMap, isRegionInPlace } from './zoom-region';

/**
 * A region opens into the map of its parts: a country into its cantons, a continent into its
 * countries. The inner map lies in its place on the outer one all the time, and only the
 * camera moves, until the inner map fills the view. In one half of the view the camera stays, and
 * both maps grow together until the inner one fills the half.
 */
export interface OpenStep {
  /** A region in its place on a map on screen. */
  region: string;
  /** The map of its parts. Its index has a `place` on that map and region. */
  into: string;
  line: string;
  title?: string;
  /** Omitted: 1.8, or 2.4 when the two maps fit on each other only nearly. */
  seconds?: number;
}

interface ChangeOver {
  /** The colour of the region that opens. */
  region: TimingWindow;
  /** The inner map comes. */
  inner: TimingWindow;
  /** The outer map steps back (exact) or goes (near). */
  outer: TimingWindow;
  /** The other regions of the outer map get quiet. */
  others: TimingWindow;
}

/**
 * How one map takes over from the other, in shares of the move. At every moment one of the
 * two is at full strength, so the picture never gets faint.
 *
 * `exact`: both have the same projection. The colour stays until the inner map covers it, so
 * the region itself seems to split; the outer map stays around it.
 * `near`: they have different ones, so a coast lies nearly on itself. They change over while
 * both are quiet and still small, where the difference is a few pixels and all is moving.
 */
const CHANGE_OVER: Readonly<Record<'exact' | 'near', ChangeOver>> = {
  exact: { region: { start: 0.7, end: 1 }, inner: { start: 0.3, end: 0.7 }, outer: { start: 0, end: 0.4 }, others: { start: 0, end: 0.4 } },
  near: { region: { start: 0, end: 0.3 }, inner: { start: 0.15, end: 0.4 }, outer: { start: 0.4, end: 0.62 }, others: { start: 0, end: 0.3 } },
};
/** Names and markers of the outer map go before the inner one comes. Only the opacity: their size follows the camera. */
const LABELS_GO: TimingWindow = { start: 0, end: 0.3, only: 'opacity' };
/** On the way back, what is lit on the inner map gets quiet before the map goes. */
const INNER_QUIET: TimingWindow = { start: 0, end: 0.3 };
const SECONDS = { exact: 1.8, near: 2.4 } as const;
const VISIBLE = 0.01;
/** Boxes this close are the same box. */
const SAME_BOX = 0.01;

const kindOf = ({ isExact }: MapPlace): keyof typeof CHANGE_OVER => (isExact ? 'exact' : 'near');

export function openMap(draft: StoryDraft, step: OpenStep): StoryDraft {
  const still = requireStill(draft, 'open');
  const { inner, outerId, place } = pairOf(draft, step);
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  const outer = world[outerId] as ElementState;
  const box = onOuter(place.box, outer, requireElement(draft, outerId));
  assertStaysInPlace(draft, inner.id, box);
  const half = halfNow(draft, outerId);
  const aside = half === 0 ? undefined : inHalf(draft, inner, { box, outer, half });
  const camera = aside ? still.camera : viewOf(box, draft.frame);
  if ((aside ? aside.inner.width / box.width : still.camera.width / camera.width) > MAX_MAP_ZOOM) throw new Error(`"open": "${step.region}" is still small on the map; zoom into it first`);

  const kind = kindOf(place);
  const isExact = kind === 'exact';
  // A map that tipped back only to raise the country lies flat again, so its parts are seen from above.
  const tilt = isLeaning(draft) ? 0 : (pictureTilt(draft.elements, still.states) ?? 0);
  const regions = childrenOf(draft.elements, outerId).filter(({ content }) => content.kind === 'map-region');
  const quiet = [...regions, ...childrenOf(draft.elements, inner.id).filter(({ content }) => content.kind === 'map-region')];
  // A marker on the map goes out on its city. One that waits stands above it, so these don't wait.
  const going = markersOn(draft, outerId).flatMap((marker) => [marker.id, ...labelsOf(marker)].filter((id) => !draft.held.has(id)));
  const waiting = [...quiet.flatMap(labelsOf), ...markersOn(draft, inner.id).flatMap((marker) => [marker.id, ...labelsOf(marker)])];
  const faded = besidesMap(draft, [], [outerId, inner.id, ...mapsUnder(draft.elements, outerId)], outerId);
  const seconds = step.seconds ?? SECONDS[kind];
  const outerState = { ...(still.states[outerId] as ElementState), ...aside?.outer };
  return {
    ...commitStill(
      // Names wait until a step asks for them, and so do the markers of the inner map.
      { ...draft, held: new Set([...draft.held, ...waiting]), faint: { ...draft.faint, ...Object.fromEntries(going.map((id) => [id, 0])) } },
      {
        title: stillTitle(draft, [inner.id], draft.title, step.title),
        line: step.line,
        states: {
          ...still.states,
          ...Object.fromEntries(faded.map((id) => [id, { ...(still.states[id] as ElementState), opacity: 0 }])),
          [outerId]: isExact ? outerState : { ...outerState, opacity: 0 },
          [inner.id]: { ...(aside?.inner ?? box), opacity: 1 },
        },
        camera,
        parentSnapshotId: still.snapshotId,
        looks: { ...looksOf(quiet), [outerId]: { dim: Math.max(isExact ? MAP_CLOSE[half === 0 ? 'fade' : 'dim'] : 0, outerState.dim ?? 0), tilt }, [inner.id]: { dim: 0, tilt } },
        // It waits where it will lie, so it neither moves nor grows.
        park: { [inner.id]: { ...box, ...(half === 0 ? {} : { half }), opacity: 0 } },
        timing: {
          ...Object.fromEntries(faded.map((id) => [id, FADE_WHILE_LEAVING])),
          ...movingWhole(changeOver(draft.elements, { innerId: inner.id, outerId, place }), half === 0 ? [] : [inner.id, outerId]),
        },
        move: { seconds, ease: 'glide', path: 'straight' },
      },
    ),
    views: withView(draft, seconds).views,
  };
}

/** The windows, with those of maps that grow only for how much of them shows: both grow in step over the whole move. */
const movingWhole = (timing: Readonly<Record<string, TimingWindow>>, growing: readonly string[]): Record<string, TimingWindow> =>
  Object.fromEntries(Object.entries(timing).map(([id, window]) => [id, growing.includes(id) ? { ...window, only: 'opacity' as const } : window]));

/** The boxes of both maps when the inner one fills its half of the view. It stays in its place on the outer one. */
function inHalf(draft: StoryDraft, inner: Element, { box, outer, half }: { box: Box; outer: Box; half: number }): { inner: Box & { half: number }; outer: Box } {
  const target = mapInHalf(inner.content.kind === 'map' ? inner.content.map : '', requireStill(draft, 'open').camera, half > 0 ? 'left' : 'right');
  const by = target.width / box.width;
  return { inner: target, outer: { x: target.x + (outer.x - box.x) * by, y: target.y + (outer.y - box.y) * by, width: outer.width * by, height: outer.height * by } };
}

const looksOf = (quiet: readonly Element[]): Record<string, MapLook> => Object.fromEntries(quiet.map(({ id }) => [id, { highlight: 0 }]));

/** The windows of the way back, when the camera leaves an opened map for the one it lies on. Nothing for every other move. `from`, `to`: the two stills. */
export function closingTiming(elements: readonly Element[], from: Readonly<Record<string, ElementState>>, to: Readonly<Record<string, ElementState>>): Record<string, TimingWindow> {
  const shows = (states: Readonly<Record<string, ElementState>>, id: string): boolean => (states[id]?.opacity ?? 0) > VISIBLE;
  for (const { id, parentId, content } of elements) {
    const place = content.kind === 'map' && parentId == null ? getMap(content.map)?.place : undefined;
    if (!place || !shows(from, id) || shows(to, id)) continue;
    const outer = elements.find((each) => each.parentId == null && each.content.kind === 'map' && each.content.map === place.map && shows(to, each.id));
    if (outer) return movingWhole(backwards(changeOver(elements, { innerId: id, outerId: outer.id, place })), from[id]?.half ? [id, outer.id] : []);
  }
  return {};
}

const backwards = (timing: Readonly<Record<string, TimingWindow>>): Record<string, TimingWindow> =>
  Object.fromEntries(Object.entries(timing).map(([id, window]) => [id, { ...window, start: 1 - window.end, end: 1 - window.start }]));

/** The windows of both maps and their parts on the way in. */
function changeOver(elements: readonly Element[], { innerId, outerId, place }: { innerId: string; outerId: string; place: MapPlace }): Record<string, TimingWindow> {
  const windows = CHANGE_OVER[kindOf(place)];
  const partsOf = (mapId: string, regionWindow: (element: Element) => TimingWindow, labels: TimingWindow): Array<[string, TimingWindow]> =>
    childrenOf(elements, mapId).flatMap((part): Array<[string, TimingWindow]> => {
      const own: Array<[string, TimingWindow]> = labelsOf(part).map((id) => [id, labels]);
      if (part.content.kind === 'map-region') return [[part.id, regionWindow(part)], ...own];
      return part.content.kind === 'marker' ? [[part.id, labels], ...own] : [];
    });
  // On the way in nothing is lit or named on the inner map yet, so these windows are for the way back.
  const mirrored = { start: 1 - INNER_QUIET.end, end: 1 - INNER_QUIET.start };
  return Object.fromEntries([
    [outerId, windows.outer],
    [innerId, windows.inner],
    ...partsOf(outerId, ({ content }) => (content.kind === 'map-region' && splitRegionRef(content.region)?.code === place.region ? windows.region : windows.others), LABELS_GO),
    ...partsOf(innerId, () => mirrored, { ...mirrored, only: 'opacity' }),
  ]);
}

const labelsOf = ({ content }: Pick<Element, 'content'>): string[] => (content.kind === 'map-region' || content.kind === 'marker' ? [content.nameId, content.figureId].filter((id) => id !== undefined) : []);

/** The inner map and where it lies, or an error that says what to use instead. */
function pairOf(draft: StoryDraft, { region, into }: OpenStep): { inner: Element; outerId: string; place: MapPlace } {
  const { content, parentId } = requireElement(draft, region);
  if (content.kind !== 'map-region' || parentId === undefined) throw new Error(`"open": "${region}" is a ${content.kind}; only a region of a map opens into a map`);
  if (!isRegionInPlace(draft, region)) throw new Error(`"open": "${region}" is not in its place on a map on screen; bring its map back first`);
  if (requireElement(draft, parentId).parentId !== undefined) throw new Error(`"open": the map of "${region}" is part of "${requireElement(draft, parentId).parentId}"; only a map on its own can be opened`);
  const ref = splitRegionRef(content.region);
  const fitting = MAP_IDS.filter((id) => {
    const place = getMap(id)?.place;
    return place !== undefined && place.map === ref?.mapId && place.region === ref.code;
  });
  const advice = fitting.length === 0 ? `there is no map of the parts of "${region}"` : `"${region}" opens into ${fitting.map((id) => `"${id}"`).join(' or ')}`;
  const inner = requireElement(draft, into);
  if (inner.content.kind !== 'map') throw new Error(`"open": "${into}" is a ${inner.content.kind}, not a map; ${advice}`);
  if (inner.parentId !== undefined) throw new Error(`"open": "${into}" is part of "${inner.parentId}"; a region opens into a map on its own`);
  const place = getMap(inner.content.map)?.place;
  if (!place) throw new Error(`"open": the map "${inner.content.map}" lies on no other map; ${advice}`);
  if (!fitting.includes(inner.content.map)) throw new Error(`"open": "${into}" shows "${place.map}/${place.region}" in detail, not "${region}"; ${advice}`);
  if ((draft.current?.states[into]?.opacity ?? 0) > VISIBLE) throw new Error(`"open": "${into}" is on screen already`);
  return { inner, outerId: parentId, place };
}

/** A box in units of a map, in the world. */
function onOuter(box: Box, outer: Box, { content }: Element): Box {
  const index = content.kind === 'map' ? getMap(content.map) : undefined;
  if (!index) throw new Error('"open": the outer map is unknown');
  const [across, down] = [outer.width / index.width, outer.height / index.height];
  return { x: outer.x + box.x * across, y: outer.y + box.y * down, width: box.width * across, height: box.height * down };
}

/** A map that another picture showed elsewhere would slide to its place while it appears, or change that picture. */
function assertStaysInPlace(draft: StoryDraft, innerId: string, box: Box): void {
  const was = fullStates(draft)[innerId];
  if (was && (['x', 'y', 'width', 'height'] as const).some((side) => Math.abs(was[side] - box[side]) > SAME_BOX)) {
    throw new Error(`"open": "${innerId}" was shown in another place before; use a map of its own here`);
  }
}

/** The view that the box fills: its width, unless the frame is wider than the map. */
function viewOf(box: Box, { designWidth, designHeight }: Frame): Camera {
  const aspect = designWidth / designHeight;
  const width = Math.max(box.width, box.height * aspect);
  const height = width / aspect;
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
}
