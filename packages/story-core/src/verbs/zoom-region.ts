import { MAP_CLOSE } from '../maps/colors';
import { childrenOf, isAttached, resolveWorldStates } from '../nesting';
import type { Camera, Element, ElementState, Frame, TimingWindow } from '../types';
import { MAX_MAP_ZOOM, center, type Box } from './arrange';
import { commitStill, fullStates, isVisible, requireElement, requireStill, spoken, type StoryDraft } from './builder';
import { assertCarried, carried, lineage, shownPart } from './carry';
import { stillTitle } from './common';
import { faintElsewhere, markersOn } from './highlight-markers';
import { markerBoxes, regionBox } from './map-layout';
import type { MapLook } from './map-look';
import { FADE_WHILE_LEAVING, clearWindow, thenReturn, type ZoomStep } from './zoom';

/**
 * The camera goes into a region that lies in its place on a map. Unlike a zoom into
 * another element it may come up to 8× closer, it may also go to a region that needs a
 * wider view than the one it leaves, and the region stays a part of its map.
 */
export interface RegionZoomFields {
  /** What the rest does. `fade`: the map and everything on it but this region nearly go, and all other elements leave. `keep`: nothing changes but the camera. Omitted: `fade`. */
  others?: 'fade' | 'keep';
  /** The labels of the region that appear: `figure` is name and figure. Not with `keep`. Omitted: `name`. */
  label?: 'none' | 'name' | 'figure';
}

const VISIBLE = 0.01;
/** The share of the view that the region fills, in its width or its height. */
const HALF = 0.5;
const ZOOM_SECONDS = 1.8;
/** Fields of other zooms, with what to say about them. */
const REFUSED = {
  fadeFirst: 'use "others"',
  reveal: 'show the detail in the next step',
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

export function zoomRegion(start: StoryDraft, step: ZoomStep, verb: string): StoryDraft {
  for (const [field, advice] of Object.entries(REFUSED)) {
    if (step[field as keyof typeof REFUSED] !== undefined) throw new Error(`"${verb}": "${field}" does not go with "${step.into}", a region in its place on a map; ${advice}`);
  }
  const isKept = step.others === 'keep';
  if (isKept && step.label !== undefined) throw new Error(`"${verb}": "label" does not go with "others": "keep", which changes nothing on the map; use "highlight" to show a label`);
  const still = requireStill(start, verb);
  const region = requireElement(start, step.into);
  const world = resolveWorldStates(start.elements, fullStates(start));
  const [target, map] = [world[step.into] as ElementState, world[region.parentId as string] as ElementState];
  const carry = step.carry ?? [];
  const onMap = carry.find((id) => isPartOf(start, id, region) || lineage(start, step.into).includes(id));
  if (onMap !== undefined) throw new Error(`"${verb}": "${onMap}" cannot be in "carry": it belongs to the map the camera moves over`);
  assertCarried(start, carry, verb);
  const close = regionWindow(target, map, still.camera, start.frame, step.fill ?? HALF);
  const window =
    carry.length === 0 ? insideMap(close, map) : clearWindow(target, still.camera, close, carry.flatMap((id) => still.states[shownPart(start, id) ?? id] ?? []));
  const { draft, looks, faded, timing } = isKept ? { draft: start, looks: {}, faded: [], timing: {} } : fading(start, region, step.label ?? 'name', carry, verb);
  const moved = { ...still.states, ...carried(start, carry, still.camera, window) };
  const seconds = step.seconds ?? ZOOM_SECONDS;
  const next = commitStill(draft, {
    title: stillTitle(start, [step.into], start.title, step.title),
    ...spoken(step.line),
    states: { ...moved, ...Object.fromEntries(faded.map((id) => [id, { ...(moved[id] as ElementState), opacity: 0 }])) },
    camera: window,
    parentSnapshotId: still.snapshotId,
    looks,
    timing,
    // Markers and names keep their size and their place only when box and camera follow one curve.
    move: { seconds, ease: 'glide', path: 'straight' },
  });
  return thenReturn(start, next, step, seconds, 'glide');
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

interface Fading {
  draft: StoryDraft;
  looks: Record<string, MapLook>;
  /** Elements beside the map that leave. */
  faded: string[];
  timing: Record<string, TimingWindow>;
}

/** The region at full strength with its labels, and the rest nearly gone. */
function fading(start: StoryDraft, region: Element, label: NonNullable<RegionZoomFields['label']>, carry: readonly string[], verb: string): Fading {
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
  const faint = { ...faintElsewhere(start, mapId), ...Object.fromEntries([...others.map(({ id }) => [id, MAP_CLOSE.others]), ...far.map((id) => [id, 0])]) };
  const faded = besides(start, [region.id, ...carry], lineage(start, region.id));
  return {
    draft: { ...start, held, faint },
    looks: {
      [mapId]: { dim: MAP_CLOSE.dim },
      [region.id]: { highlight: 1 },
      ...Object.fromEntries(others.map(({ id }) => [id, { highlight: 0 }])),
      ...Object.fromEntries([content.nameId, content.figureId].flatMap((id) => (id !== undefined && !held.has(id) ? [[id, { opacity: 1 }]] : []))),
    },
    faded,
    // Not for markers and labels: their size would leave the curve of the camera.
    timing: Object.fromEntries([mapId, ...others.map(({ id }) => id), ...faded].map((id) => [id, FADE_WHILE_LEAVING])),
  };
}

/** The markers of the map that are not in the box of the region, with their labels. */
function markersOutside(draft: StoryDraft, region: Element, mapId: string): string[] {
  if (region.content.kind !== 'region') return [];
  const { x, y, width, height } = regionBox(region.content);
  return markersOn(draft, mapId).flatMap(({ id, content }) => {
    const { at } = markerBoxes(requireElement(draft, id), draft.elements);
    const isInside = at.x >= x && at.x <= x + width && at.y >= y && at.y <= y + height;
    return isInside ? [] : [id, content.nameId, content.figureId].filter((each) => each !== undefined);
  });
}

/** Everything that stands on its own on the still except `stay`, what belongs to them, and `holders`, the map and what holds it. Connectors go with their ends. */
function besides(draft: StoryDraft, stay: readonly string[], holders: readonly string[]): string[] {
  return Object.keys(draft.current?.states ?? {}).filter(
    (id) => isVisible(draft.current, id) && requireElement(draft, id).content.kind !== 'connector' && !holders.includes(id) && !lineage(draft, id).some((each) => stay.includes(each)),
  );
}
