import { canHaveChildren, isStrokeContent } from '../kinds';
import { mapsUnder } from '../maps/stack';
import { resolveWorldStates } from '../nesting';
import { cameraOrFrame } from '../camera';
import type { Camera, ElementState, Snapshot, TimingWindow, TransitionEase } from '../types';
import { bounds, center, type Box } from './arrange';
import { commitStill, fullStates, isVisible, requireElement, requireStill, type StoryDraft } from './builder';
import { partId, verbStates } from './children';
import { assertDistinct, exitStates, resolveExit, stillTitle, type ExitFields } from './common';
import { fadeFirst, othersOnScreen, type FadeFirstFields } from './fade-first';
import { isInCorner, regionInCorner } from './map-corner';
import type { Corner } from './map-layout';
import type { MapLook } from './map-look';
import { descendants } from './regroup';

/** Where the parts that leave a composite land. */
export type DecomposeTarget = 'header' | 'rail' | 'center' | 'corner';

/**
 * Take parts out of a composite (a card or a group): the kept parts fly out and
 * grow into a header (or a left rail, or the centre), keeping their arrangement,
 * while the rest of the composite and everything else on screen leaves.
 * `recompose` puts them back.
 *
 * A region of a map can also go to a corner of the frame, with its name beside it: the
 * legend of the picture that follows.
 */
export interface DecomposeStep extends ExitFields, FadeFirstFields {
  from: string;
  /** Parts by role (`icon`, `title`, `body`) or by child id. */
  keep: string[];
  /** Omitted means `header`. */
  into?: DecomposeTarget;
  /** The corner for `into: 'corner'`. Omitted: `top-right`. */
  at?: Corner;
  line: string;
  title?: string;
  seconds?: number;
  ease?: TransitionEase;
}

/** The composite goes back together where it last stood, with the picture it stood in. */
export interface RecomposeStep {
  into: string;
  line: string;
  title?: string;
  seconds?: number;
  ease?: TransitionEase;
}

const VISIBLE = 0.01;
/** The rest leaves first; the kept parts start a little later and land last. */
const EXIT_WINDOW: TimingWindow = { start: 0, end: 0.45 };
const KEPT_WINDOW: TimingWindow = { start: 0.1, end: 1 };
/** Back from a corner: what stood there leaves first, and the map comes as its region nears its place. */
const MAP_RETURNS: TimingWindow = { start: 0.45, end: 1 };
const CORNER_SECONDS = 1.6;
/** For the still on which countries wait on their hidden map. */
const WAITING_SECONDS = 0.1;

/** Regions of the view the kept parts are fitted into, as shares of it. */
const REGIONS: Record<Exclude<DecomposeTarget, 'corner'>, { x: number; y: number; width: number; height: number }> = {
  header: { x: 0.08, y: 0.06, width: 0.84, height: 0.18 },
  rail: { x: 0.04, y: 0.3, width: 0.3, height: 0.4 },
  center: { x: 0.2, y: 0.3, width: 0.6, height: 0.4 },
};

export function decompose(draft: StoryDraft, step: DecomposeStep): StoryDraft {
  if (step.at !== undefined && step.into !== 'corner') throw new Error('"decompose": "at" names the corner for "into": "corner"');
  if (step.fadeFirst) {
    // Everything but the composite fades in place first; then its parts come apart.
    if (!isVisible(requireStill(draft, 'decompose'), step.from) && step.into !== 'corner') throw new Error(`"decompose": "${step.from}" is not on screen`);
    const title = stillTitle(draft, [step.from], draft.title, step.title);
    return decompose(fadeFirst(draft, othersOnScreen(draft, [step.from]), title), { ...step, fadeFirst: false });
  }
  const still = requireStill(draft, 'decompose');
  const composite = requireElement(draft, step.from);
  if (!canHaveChildren(composite.content)) throw new Error(`"decompose": "${step.from}" is a ${composite.content.kind}, which has no parts`);
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  const whole = world[step.from];
  // The map of a region that has left it already may be gone.
  if ((!whole || whole.opacity <= VISIBLE) && step.into !== 'corner') throw new Error(`"decompose": "${step.from}" is not on screen`);
  const keep = step.keep.map((part) => {
    const id = partId(draft.elements, composite, part);
    if (!id) throw new Error(`"decompose": "${part}" is not a part of "${step.from}"`);
    return id;
  });
  assertDistinct(keep, 'decompose');
  const boxes: Record<string, ElementState> = {};
  for (const id of keep) {
    const box = world[id];
    if (!box || box.opacity <= VISIBLE) throw new Error(`"decompose": part "${id}" is not showing`);
    boxes[id] = box;
  }
  if (step.into === 'corner') return toCorner(draft, step, keep);
  const landed = fitBlock(boxes, step.into ?? 'header', still.camera);
  const kept = new Set(keep);
  const leaving = Object.entries(still.states)
    .filter(([id, box]) => !kept.has(id) && box.opacity > VISIBLE && !isStrokeContent(requireElement(draft, id).content))
    .map(([id]) => id);
  const exit = resolveExit(step, { to: 'place', style: 'fade' });
  const gone = exitStates(leaving, still.states, exit, { camera: still.camera, boxOf: (id) => world[id], ...(whole ? { focus: center(whole) } : {}) });
  const timing: Record<string, TimingWindow> = {};
  for (const id of leaving) timing[id] = EXIT_WINDOW;
  for (const id of keep) timing[id] = KEPT_WINDOW;
  return commitStill(withDeparture(draft, step.from), {
    title: stillTitle(draft, [step.from], draft.title, step.title),
    line: step.line,
    states: { ...still.states, ...gone, ...landed },
    camera: still.camera,
    timing,
    move: { seconds: step.seconds ?? 1.6, ease: step.ease ?? 'settle', path: 'straight' },
  });
}

/**
 * A region goes to a corner of the frame, in one move of the camera, the region and its
 * name. Everything else fades in its place, the map too: the camera is the whole frame
 * afterwards, whatever it was before, so the next picture has all the room.
 */
function toCorner(draft: StoryDraft, step: DecomposeStep, keep: readonly string[]): StoryDraft {
  const still = requireStill(draft, 'decompose');
  const [regionId] = keep;
  if (regionId === undefined || keep.length !== 1) throw new Error(`"decompose": "into": "corner" takes one region of a map, and "keep" names ${keep.length}`);
  const { content } = requireElement(draft, regionId);
  if (content.kind !== 'region') throw new Error(`"decompose": "${regionId}" is a ${content.kind}; only a region of a map can stand in a corner`);
  const { region, labels } = regionInCorner(draft, regionId, step.at ?? 'top-right');
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  const leaving = Object.entries(still.states)
    .filter(([id, box]) => id !== regionId && box.opacity > VISIBLE && !isStrokeContent(requireElement(draft, id).content))
    .map(([id]) => id);
  const from = world[step.from];
  const gone = exitStates(leaving, still.states, resolveExit(step, { to: 'place', style: 'fade' }), { camera: still.camera, boxOf: (id) => world[id], ...(from ? { focus: center(from) } : {}) });
  const figure = content.figureId === undefined ? [] : [content.figureId];
  return commitStill(
    { ...withDeparture(draft, step.from), held: new Set([...draft.held, ...figure].filter((id) => id !== content.nameId)) },
    {
      title: stillTitle(draft, [regionId], draft.title, step.title),
      line: step.line,
      states: { ...still.states, ...gone, [regionId]: region },
      inside: labels,
      looks: { [regionId]: { highlight: 1 } },
      camera: cameraOrFrame(draft.frame, undefined),
      // The region and its name have the whole move, and one curve with the camera: so neither is stretched on the way.
      timing: Object.fromEntries([...leaving.map((id) => [id, EXIT_WINDOW]), ...figure.map((id) => [id, { ...EXIT_WINDOW, only: 'opacity' }])]),
      move: { seconds: step.seconds ?? CORNER_SECONDS, ease: step.ease ?? 'glide', path: 'straight' },
    },
  );
}

/** The draft with the picture remembered from which a region leaves its map. When another has left it before, the map is in an earlier picture. */
function withDeparture(draft: StoryDraft, mapId: string): StoryDraft {
  const still = requireStill(draft, 'decompose');
  if (requireElement(draft, mapId).content.kind !== 'map' || !isVisible(still, mapId)) return draft;
  return { ...draft, departures: { ...draft.departures, [mapId]: { snapshotId: still.snapshotId, held: draft.held, faint: draft.faint } } };
}

export function recompose(draft: StoryDraft, step: RecomposeStep): StoryDraft {
  const still = requireStill(draft, 'recompose');
  const composite = requireElement(draft, step.into);
  if (!canHaveChildren(composite.content)) throw new Error(`"recompose": "${step.into}" is a ${composite.content.kind}, which has no parts`);
  const target = [...draft.snapshots]
    .reverse()
    .find((snapshot) => {
      if (snapshot.id === still.snapshotId || snapshot.kind === 'interim') return false;
      const box = resolveWorldStates(draft.elements, snapshot.states)[step.into];
      return box != null && box.opacity > VISIBLE;
    });
  if (!target) throw new Error(`"recompose": "${step.into}" was never on screen`);
  const parts = new Set(draft.elements.filter((element) => element.parentId === step.into).map((element) => element.id));
  const restored: Record<string, ElementState> = {};
  for (const [id, state] of Object.entries(verbStates(draft.elements, target.states))) {
    if (!parts.has(id)) restored[id] = state;
  }
  const leaving = Object.entries(still.states)
    .filter(([id, box]) => box.opacity > VISIBLE && !parts.has(id) && (restored[id]?.opacity ?? 0) <= VISIBLE)
    .filter(([id]) => !isStrokeContent(requireElement(draft, id).content))
    .map(([id]) => id);
  const camera: Camera = cameraOrFrame(draft.frame, target.camera);
  const gone = exitStates(leaving, still.states, { to: 'place', style: 'fade' }, { camera: still.camera, boxOf: (id) => still.states[id] });
  const isFromCorner = [...parts].some((id) => isInCorner(draft.elements, fullStates(draft), id));
  const map = composite.content.kind === 'map' ? mapAsBefore(draft, composite.id, target) : undefined;
  const ready = map ? partsOnMap(draft, composite.id, map, step.title ?? target.title) : draft;
  return commitStill(ready, {
    title: step.title ?? target.title,
    line: step.line,
    states: { ...gone, ...restored },
    camera,
    ...(map ? { inside: map.inside, looks: map.looks, park: map.park } : {}),
    ...(isFromCorner ? { timing: Object.fromEntries([...leaving.map((id) => [id, EXIT_WINDOW]), ...Object.keys(restored).filter((id) => !isVisible(still, id)).map((id) => [id, MAP_RETURNS])]) } : {}),
    move: { seconds: step.seconds ?? (isFromCorner ? CORNER_SECONDS : 1.4), ease: step.ease ?? (isFromCorner ? 'glide' : 'settle'), path: 'straight' },
  });
}

/**
 * The draft for a map that comes back. Countries that faded in a corner, such as one that
 * another took the place of, first go to their places on the hidden map, in a moment without
 * a word. Else they would fly in from the corner while they appear.
 */
function partsOnMap(draft: StoryDraft, mapId: string, { draft: restored, inside, looks, park }: MapBefore, title: string): StoryDraft {
  const still = requireStill(draft, 'recompose');
  const away = draft.elements.filter(({ id, parentId }) => parentId === mapId && still.states[id]?.detached === true);
  const faded = away.filter(({ id }) => !isVisible(still, id)).map(({ id }) => id);
  if (faded.length === 0) return restored;
  const stays = new Set(away.flatMap(({ id }) => (faded.includes(id) ? [] : [id, ...descendants(draft, [id])])));
  const others = <T,>(all: Readonly<Record<string, T>>): Record<string, T> => Object.fromEntries(Object.entries(all).filter(([id]) => !stays.has(id)));
  // The country in the corner keeps its name there, whether it shows on the map or waits.
  const held = new Set([...[...restored.held].filter((id) => !stays.has(id)), ...[...draft.held].filter((id) => stays.has(id))]);
  const prepared = commitStill({ ...restored, held }, {
    title: `${title} · next`,
    line: '',
    hold: 0,
    kind: 'interim',
    states: { ...Object.fromEntries(Object.entries(still.states).filter(([id]) => !faded.includes(id))), ...park },
    inside: others(inside),
    looks: others(looks),
    camera: still.camera,
    move: { seconds: WAITING_SECONDS, ease: 'linear', path: 'straight' },
  });
  return { ...prepared, held: restored.held, faint: restored.faint };
}

interface MapBefore {
  draft: StoryDraft;
  inside: Record<string, ElementState>;
  looks: Record<string, MapLook>;
  park: Record<string, ElementState>;
}

/**
 * A map as it was in an earlier picture: its regions, markers and labels with their looks, also
 * when pictures without the map came in between. `park`: it waits hidden in its place where it
 * comes from, so that it fades in as one. The maps that showed under it come with it.
 */
function mapAsBefore(draft: StoryDraft, mapId: string, { id: targetId, states }: Snapshot): MapBefore {
  const maps = [mapId, ...mapsUnder(draft.elements, mapId).filter((id) => (states[id]?.opacity ?? 0) > VISIBLE)];
  const on = new Set([...maps, ...descendants(draft, maps)]);
  const before = Object.fromEntries(Object.entries(states).filter(([id]) => on.has(id)));
  const left = draft.departures[mapId]?.snapshotId === targetId ? draft.departures[mapId] : undefined;
  const others = (ids: Iterable<string>): string[] => [...ids].filter((id) => !on.has(id));
  const restored = left && {
    ...draft,
    held: new Set([...others(draft.held), ...[...left.held].filter((id) => on.has(id))]),
    faint: Object.fromEntries([...Object.entries(draft.faint).filter(([id]) => !on.has(id)), ...Object.entries(left.faint).filter(([id]) => on.has(id))]),
  };
  return {
    draft: restored ?? draft,
    inside: Object.fromEntries(Object.entries(before).filter(([id, state]) => !maps.includes(id) && state.detached !== true)),
    looks: Object.fromEntries(
      Object.entries(before).flatMap(([id, { highlight, dim, opacity }]): Array<[string, MapLook]> => (highlight !== undefined ? [[id, { highlight }]] : dim !== undefined ? [[id, { dim }]] : restored?.held.has(id) ? [] : [[id, { opacity }]])),
    ),
    park: Object.fromEntries(maps.flatMap((id) => (states[id] ? [[id, { ...states[id], opacity: 0 }]] : []))),
  };
}

/**
 * The kept parts scaled together into the target region of the view, so they keep
 * their arrangement: an icon beside its title stays beside it, only larger.
 */
function fitBlock(boxes: Record<string, ElementState>, target: Exclude<DecomposeTarget, 'corner'>, view: Camera): Record<string, ElementState> {
  const block = bounds(Object.values(boxes)) as Box;
  const share = REGIONS[target];
  const region = {
    x: view.x + view.width * share.x,
    y: view.y + view.height * share.y,
    width: view.width * share.width,
    height: view.height * share.height,
  };
  const scale = Math.min(region.width / Math.max(block.width, 1), region.height / Math.max(block.height, 1));
  const width = block.width * scale;
  const height = block.height * scale;
  const left = target === 'rail' ? region.x : region.x + (region.width - width) / 2;
  const top = target === 'header' ? region.y : region.y + (region.height - height) / 2;
  const landed: Record<string, ElementState> = {};
  for (const [id, box] of Object.entries(boxes)) {
    landed[id] = {
      x: left + (box.x - block.x) * scale,
      y: top + (box.y - block.y) * scale,
      width: box.width * scale,
      height: box.height * scale,
      opacity: 1,
      detached: true,
    };
  }
  return landed;
}
