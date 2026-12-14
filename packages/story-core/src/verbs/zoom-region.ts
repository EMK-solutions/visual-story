import { getMap, splitRegionRef } from '../maps';
import { MAP_CLOSE, type MapCloseLevel } from '../maps/colors';
import { markerCountry } from '../maps/marker-country';
import { mapsUnder } from '../maps/stack';
import { childrenOf, isAttached, resolveWorldStates } from '../nesting';
import type { Camera, Element, ElementState, Frame, TimingWindow } from '../types';
import { MAX_MAP_ZOOM, center, type Box } from './arrange';
import { commitStill, fullStates, isVisible, requireElement, requireStill, returnTo, spoken, withView, type StoryDraft } from './builder';
import { assertCarried, carried, lineage, shownPart } from './carry';
import { FADE_WHILE_LEAVING, LEAVING, assertDistinct, stillTitle } from './common';
import { withCounting } from './counting';
import { faintElsewhere, markersOn } from './highlight-markers';
import { mergedLooks, type MapLook } from './map-look';
import { mapsShown } from './map-return';
import { REGION_NUMBERS, numbersBeside, type NumbersSide } from './region-numbers';
import { measureStat } from './stat-size';
import { assertOnItsOwn, tiltLooks } from './tilt-map';
import { clearWindow, type ZoomStep } from './zoom';

/**
 * The camera goes into a region that lies in its place on a map. Unlike a zoom into
 * another element it may come up to 8× closer, it may also go to a region that needs a
 * wider view than the one it leaves, and the region stays a part of its map.
 */
export interface RegionZoomFields {
  /** How much of the rest of the map stays, from all to nearly nothing (`MAP_CLOSE`). `keep`: nothing changes but the camera. With the others the names and markers of other regions go, and all other elements leave. Omitted: `dim`. */
  others?: 'keep' | MapCloseLevel;
  /** The labels of the region that appear: `figure` is name and figure. Not with `keep`. Omitted: `name`. */
  label?: 'none' | 'name' | 'figure';
  /** The side of the region on which the numbers in `reveal` stand. Omitted: `right`. */
  revealAt?: NumbersSide;
  /** Degrees by which the map is tipped back at the end, 0 to 55: it tips while the camera moves, in one movement. Omitted: it stays as it is. */
  tilt?: number;
}

const VISIBLE = 0.01;
const ZOOM_SECONDS = 1.8;
/** The share of the view that the region fills, in its width or its height. The map index knows how large a name may be there (`MapRegion.close`). */
const HALF = 0.5;
/**
 * The name of the country comes when the country is large enough for it, and is gone before
 * that is over on the way back: further away it lies over the names of the markers there.
 * Only the opacity, as for all names and markers: their size follows the camera.
 */
const NAME_COMES: TimingWindow = { start: 0.6, end: 1, only: 'opacity' };
/** Numbers fade in beside the country as the camera lands. Then they count up while the line is spoken. */
const NUMBERS_COME: TimingWindow = { start: 0.6, end: 1 };
const NAME_LEAVES: TimingWindow = { start: 0, end: 0.4, only: 'opacity' };
/** The other names and markers go along with the land under them. */
const GOES_WITH_LAND: TimingWindow = { ...FADE_WHILE_LEAVING, only: 'opacity' };
/** Fields of other zooms, with what to say about them. */
const REFUSED = {
  fadeFirst: 'use "others"',
  arrange: 'nothing is laid out',
  size: 'nothing is laid out',
  enterFrom: 'nothing enters',
  enterStyle: 'nothing enters',
  entrance: 'nothing enters',
} as const satisfies Partial<Record<keyof ZoomStep, string>>;

/** A region that shows as a part of its map, not one that a step took off it. */
export function isRegionInPlace(draft: StoryDraft, id: string): boolean {
  const element = draft.elements.find((each) => each.id === id);
  if (element?.content.kind !== 'region' || element.parentId === undefined) return false;
  const states = fullStates(draft);
  const map = resolveWorldStates(draft.elements, states)[element.parentId];
  return isAttached(element, states[id]) && map !== undefined && map.opacity > VISIBLE;
}

export function zoomRegion(before: StoryDraft, step: ZoomStep, verb: string): StoryDraft {
  for (const [field, advice] of Object.entries(REFUSED)) {
    if (step[field as keyof typeof REFUSED] !== undefined) throw new Error(`"${verb}": "${field}" does not go with "${step.into}", a region in its place on a map; ${advice}`);
  }
  const level = step.others ?? 'dim';
  if (level === 'keep' && step.label !== undefined) throw new Error(`"${verb}": "label" does not go with "others": "keep", which changes nothing on the map; use "highlight" to show a label`);
  const start = withoutWaiting(withNumbers(before, step, verb), step.reveal ?? []);
  const isUsedBefore = (id: string): boolean => before.snapshots.some(({ states }) => states[id] !== undefined);
  const still = requireStill(start, verb);
  const region = requireElement(start, step.into);
  const world = resolveWorldStates(start.elements, fullStates(start));
  const [target, map] = [world[step.into] as ElementState, world[region.parentId as string] as ElementState];
  const carry = step.carry ?? [];
  const onMap = carry.find((id) => isPartOf(start, id, region) || lineage(start, step.into).includes(id));
  if (onMap !== undefined) throw new Error(`"${verb}": "${onMap}" cannot be in "carry": it belongs to the map the camera moves over`);
  assertCarried(start, carry, verb);
  const close = regionWindow(target, map, still.camera, start.frame, step.fill ?? HALF);
  const beside = step.reveal && revealed(start, step, { target, window: close });
  const window = beside
    ? beside.window
    : carry.length === 0 ? insideMap(close, map) : clearWindow(target, still.camera, close, carry.flatMap((id) => still.states[shownPart(start, id) ?? id] ?? []));
  const { draft, looks, faded, timing } = level === 'keep' ? { draft: start, looks: {}, faded: [], timing: {} } : fading(start, region, { level, label: step.label ?? 'name', carry }, verb);
  const moved = { ...still.states, ...carried(start, carry, still.camera, window), ...beside?.states };
  const seconds = step.seconds ?? ZOOM_SECONDS;
  const next = commitStill(draft, {
    title: stillTitle(start, [step.into], start.title, step.title),
    ...spoken(step.line),
    states: { ...moved, ...Object.fromEntries(faded.map((id) => [id, { ...(moved[id] as ElementState), opacity: 0 }])) },
    camera: window,
    parentSnapshotId: still.snapshotId,
    looks: mergedLooks(looks, tipped(start, step, { camera: window, faded }, verb)),
    timing: { ...timing, ...Object.fromEntries(Object.keys(beside?.states ?? {}).map((id) => [id, NUMBERS_COME])) },
    // They wait where they will stand, so they come up in their place. One of an earlier zoom has no box there (`withoutWaiting`), and comes up in its place by that.
    ...(beside ? { park: Object.fromEntries(Object.entries(beside.states).flatMap(([id, { counting: _counting, ...state }]) => (isUsedBefore(id) ? [] : [[id, { ...state, opacity: 0 }]]))) } : {}),
    // Markers and names keep their size and their place only when box and camera follow one curve.
    move: { seconds, ease: 'glide', path: 'straight' },
  });
  if (!step.return) return { ...next, views: withView(start, seconds).views };
  // What waits and what is faint belongs to the picture on screen, so it goes back with it.
  return returnTo({ ...next, held: start.held, faint: start.faint }, still.snapshotId, step.return.line, { seconds: step.return.seconds ?? seconds, ease: 'glide', path: 'straight' }, {
    ...namesLeave(next, region, still.snapshotId),
    ...Object.fromEntries((step.reveal ?? []).map((id) => [id, LEAVING])),
  });
}

/** The tilt the zoom asks for, for the maps that stay. Nothing when it asks for none: they keep theirs. */
function tipped(draft: StoryDraft, { into, tilt }: ZoomStep, { camera, faded }: { camera: Camera; faded: readonly string[] }, verb: string): Record<string, MapLook> {
  if (tilt === undefined) return {};
  assertOnItsOwn(draft, requireElement(draft, into).parentId as string, verb);
  const maps = mapsShown(draft.elements, requireStill(draft, verb).states).filter((id) => !faded.includes(id));
  return tiltLooks(draft, { tilt, maps, camera }, verb);
}

/** The draft with the numbers of `reveal` drawn as large as their boxes. Refuses what can't stand beside a region. */
function withNumbers(draft: StoryDraft, { into, reveal, revealAt, others, carry }: ZoomStep, verb: string): StoryDraft {
  if (reveal === undefined) {
    if (revealAt !== undefined) throw new Error(`"${verb}": "revealAt" says where the numbers of "reveal" stand; there are none`);
    return draft;
  }
  const refused = others === 'keep' ? '"others": "keep", which changes nothing but the camera' : carry && carry.length > 0 ? '"carry"; show one of them in another step' : undefined;
  if (refused) throw new Error(`"${verb}": "reveal" into "${into}" does not go with ${refused}`);
  assertDistinct(reveal, verb);
  if (reveal.length === 0 || reveal.length > REGION_NUMBERS.most) throw new Error(`"${verb}": "reveal" takes one to ${REGION_NUMBERS.most} numbers beside a region, not ${reveal.length}`);
  for (const id of reveal) {
    const { content, parentId } = requireElement(draft, id);
    if (content.kind !== 'stat') throw new Error(`"${verb}": "${id}" is a ${content.kind}; only numbers ("stat") can stand beside a region`);
    if (parentId !== undefined) throw new Error(`"${verb}": "${id}" is a part of "${parentId}"; a number beside a region stands on its own`);
    if (isVisible(draft.current, id)) throw new Error(`"${verb}": "${id}" is already on screen`);
    // Its type follows its box from now on, in every picture.
    if (content.sizedBy !== 'box' && draft.snapshots.some(({ states }) => (states[id]?.opacity ?? 0) > VISIBLE)) throw new Error(`"${verb}": "${id}" shows in an earlier picture, and would look different there; use a number of its own beside "${into}"`);
  }
  const elements = draft.elements.map((element) => (reveal.includes(element.id) && element.content.kind === 'stat' ? { ...element, content: { ...element.content, sizedBy: 'box' as const } } : element));
  return { ...draft, elements };
}

/**
 * The draft without the boxes at which hidden numbers wait on the current still, for an
 * earlier zoom. They would slide in from there. Other boxes would not do either: the still
 * is an end of the earlier moves too, and without a box a number is in its place in all.
 */
function withoutWaiting(draft: StoryDraft, ids: readonly string[]): StoryDraft {
  const { current } = draft;
  if (!current || !ids.some((id) => fullStates(draft)[id])) return draft;
  const without = (states: Record<string, ElementState>): Record<string, ElementState> => Object.fromEntries(Object.entries(states).filter(([id]) => !ids.includes(id)));
  return {
    ...draft,
    snapshots: draft.snapshots.map((snapshot) => (snapshot.id === current.snapshotId ? { ...snapshot, states: without(snapshot.states) } : snapshot)),
    current: { ...current, states: without(current.states) },
  };
}

/** The view with the region and its numbers side by side, and the numbers, which count up while the line is spoken. Without a line there is no time for it. */
function revealed(draft: StoryDraft, { into, reveal = [], revealAt, line }: ZoomStep, { target, window }: { target: Box; window: Camera }): { window: Camera; states: Record<string, ElementState> } {
  const sizes = reveal.flatMap((id) => {
    const { content } = requireElement(draft, id);
    return content.kind === 'stat' ? [measureStat(content).size] : [];
  });
  const placed = numbersBeside({ target, window, frame: draft.frame, sizes, side: revealAt ?? 'right' });
  if (!placed) throw new Error(`"${into}" leaves too little room for its numbers; use a smaller "fill"`);
  const states = Object.fromEntries(reveal.map((id, index): [string, ElementState] => [id, { ...(placed.boxes[index] as Box), opacity: 1 }]));
  return { window: placed.window, states: withCounting(draft, states, reveal, !!line?.trim()) };
}

/** The windows of the labels of a region that the earlier picture does not show. */
function namesLeave({ snapshots }: StoryDraft, { content }: Element, earlierId: string): Record<string, TimingWindow> {
  const earlier = snapshots.find(({ id }) => id === earlierId)?.states ?? {};
  const labels = content.kind === 'region' ? [content.nameId, content.figureId] : [];
  return Object.fromEntries(labels.flatMap((id) => (id === undefined || (earlier[id]?.opacity ?? 0) > VISIBLE ? [] : [[id, NAME_LEAVES]])));
}

/** On the map of the region as a part of it. A region that has left the map is not. */
function isPartOf(draft: StoryDraft, id: string, region: Element): boolean {
  const states = fullStates(draft);
  const family = lineage(draft, id);
  return family.includes(region.parentId as string) && family.every((each) => each === region.parentId || states[each]?.detached !== true);
}

/** A window of the frame's shape, centred on the region. The map is drawn at most `MAX_MAP_ZOOM` times as wide as the frame, and a move comes at most as much closer. */
function regionWindow(target: Box, map: Box, from: Camera, frame: Frame, share: number): Camera {
  const aspect = frame.designWidth / frame.designHeight;
  const width = Math.max(target.width / share, (target.height / share) * aspect, map.width / MAX_MAP_ZOOM, from.width / MAX_MAP_ZOOM);
  const middle = center(target);
  return { x: middle.x - width / 2, y: middle.y - width / aspect / 2, width, height: width / aspect };
}

/** The window moved until it shows nothing beside the map. Unchanged when it is larger than the map. */
function insideMap(window: Camera, map: Box): Camera {
  if (window.width > map.width || window.height > map.height) return window;
  const within = (at: number, length: number, from: number, whole: number): number => Math.min(Math.max(at, from), from + whole - length);
  return { ...window, x: within(window.x, window.width, map.x, map.width), y: within(window.y, window.height, map.y, map.height) };
}

interface FadingChoice {
  level: MapCloseLevel;
  label: NonNullable<RegionZoomFields['label']>;
  carry: readonly string[];
}

interface Fading {
  draft: StoryDraft;
  looks: Record<string, MapLook>;
  /** Elements beside the map that leave. */
  faded: string[];
  timing: Record<string, TimingWindow>;
}

/** The region at full strength with its labels, and the rest as faint as the level says. The other regions are quiet, and so look like the land. */
function fading(start: StoryDraft, region: Element, { level, label, carry }: FadingChoice, verb: string): Fading {
  const { content } = region;
  const mapId = region.parentId as string;
  if (content.kind !== 'region') throw new Error(`"${region.id}" is not a region`);
  if (label === 'figure' && content.figureId === undefined) throw new Error(`"${verb}": "${region.id}" has no figure to show`);
  const states = fullStates(start);
  const shown = new Set(label === 'none' ? [] : [content.nameId, ...(label === 'figure' ? [content.figureId] : [])]);
  const others = childrenOf(start.elements, mapId).filter((each) => each.content.kind === 'region' && each.id !== region.id && isAttached(each, states[each.id]));
  // The other regions are quiet, and a quiet region shows no label: theirs wait until a step asks for them again.
  const waiting = others.flatMap(({ content: each }) => (each.kind === 'region' ? [each.nameId, each.figureId].filter((id) => id !== undefined) : []));
  const held = new Set([...start.held, ...waiting].filter((id) => !shown.has(id)));
  const far = markersOutside(start, region, mapId);
  const faint = { ...faintElsewhere(start, mapId), ...Object.fromEntries(far.map((id) => [id, 0])) };
  const faded = besides(start, [region.id, ...carry], [...lineage(start, region.id), ...mapsUnder(start.elements, mapId)]);
  return {
    draft: { ...start, held, faint },
    looks: {
      [mapId]: { dim: MAP_CLOSE[level] },
      [region.id]: { highlight: 1 },
      ...Object.fromEntries(others.map(({ id }) => [id, { highlight: 0 }])),
      ...Object.fromEntries([content.nameId, content.figureId].flatMap((id) => (id !== undefined && !held.has(id) ? [[id, { opacity: 1 }]] : []))),
    },
    faded,
    timing: Object.fromEntries([
      ...[mapId, ...others.map(({ id }) => id), ...faded].map((id) => [id, FADE_WHILE_LEAVING]),
      ...[...waiting, ...far].map((id) => [id, GOES_WITH_LAND]),
      ...[content.nameId, content.figureId].flatMap((id) => (id === undefined ? [] : [[id, shown.has(id) ? NAME_COMES : NAME_LEAVES]])),
    ]),
  };
}

/** The markers of the map that are not in the country of the region, with their labels. */
function markersOutside(draft: StoryDraft, region: Element, mapId: string): string[] {
  const map = requireElement(draft, mapId).content;
  const index = map.kind === 'map' ? getMap(map.map) : undefined;
  const code = region.content.kind === 'region' ? splitRegionRef(region.content.region)?.code : undefined;
  if (!index || code === undefined) return [];
  return markersOn(draft, mapId).flatMap(({ id, content }) => (markerCountry(index, content) === code ? [] : [id, content.nameId, content.figureId].filter((each) => each !== undefined)));
}

/** Everything that stands on its own on the still except `stay`, what belongs to them, and `holders`: the map, what holds it and the maps under it. Connectors go with their ends. */
export function besides(draft: StoryDraft, stay: readonly string[], holders: readonly string[]): string[] {
  return Object.keys(draft.current?.states ?? {}).filter(
    (id) => isVisible(draft.current, id) && requireElement(draft, id).content.kind !== 'connector' && !holders.includes(id) && !lineage(draft, id).some((each) => stay.includes(each)),
  );
}
