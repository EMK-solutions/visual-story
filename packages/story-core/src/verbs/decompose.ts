import { canHaveChildren, isStrokeContent } from '../kinds';
import { resolveWorldStates } from '../nesting';
import { cameraOrFrame } from '../camera';
import type { Camera, ElementState, TimingWindow, TransitionEase } from '../types';
import { bounds, center, type Box } from './arrange';
import { commitStill, fullStates, isVisible, requireElement, requireStill, withMapRegionsReady, type StoryDraft } from './builder';
import { partId, verbStates } from './children';
import { assertDistinct, exitStates, resolveExit, stillTitle, type ExitFields } from './common';
import { fadeFirst, othersOnScreen, type FadeFirstFields } from './fade-first';
import { isInCorner, regionInCorner } from './map-corner';
import type { Corner } from './map-layout';
import { mapsAsBefore, mapsShown, regionsAlone, withRegionsBack } from './map-return';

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
  /** The corner for `into: 'corner'`. Omitted: `top-left`, where one starts to read: the country, then its name. */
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
    const faded = fadeFirst(draft, othersOnScreen(draft, [step.from]), title);
    // The picture the part leaves is the one before the fade.
    return takeApart(faded, { ...step, fadeFirst: false }, withDeparture(draft, step.from).departures);
  }
  return takeApart(draft, step, withDeparture(draft, step.from).departures);
}

/** `departures`: with the picture to which `recompose` returns. */
function takeApart(before: StoryDraft, step: DecomposeStep, departures: StoryDraft['departures']): StoryDraft {
  const draft = { ...before, departures };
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
  return commitStill(draft, {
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
  if (content.kind !== 'map-region') throw new Error(`"decompose": "${regionId}" is a ${content.kind}; only a region of a map can stand in a corner`);
  const { region, labels } = regionInCorner(draft, regionId, step.at ?? 'top-left');
  const world = resolveWorldStates(draft.elements, fullStates(draft));
  const leaving = Object.entries(still.states)
    .filter(([id, box]) => id !== regionId && box.opacity > VISIBLE && !isStrokeContent(requireElement(draft, id).content))
    .map(([id]) => id);
  const from = world[step.from];
  const gone = exitStates(leaving, still.states, resolveExit(step, { to: 'place', style: 'fade' }), { camera: still.camera, boxOf: (id) => world[id], ...(from ? { focus: center(from) } : {}) });
  const figure = content.figureId === undefined ? [] : [content.figureId];
  const { nameId } = content;
  return commitStill(
    {
      ...draft,
      held: new Set([...draft.held, ...figure].filter((id) => id !== nameId)),
      faint: Object.fromEntries(Object.entries(draft.faint).filter(([id]) => id !== nameId)),
    },
    {
      title: stillTitle(draft, [regionId], draft.title, step.title),
      line: step.line,
      states: { ...still.states, ...gone, [regionId]: region },
      inside: labels,
      // Also when the region had stepped back on the map, with a fainter name.
      looks: { [regionId]: { highlight: 1 }, ...(nameId === undefined ? {} : { [nameId]: { opacity: 1 } }) },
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
  return { ...draft, departures: { ...draft.departures, [mapId]: still.snapshotId } };
}

export function recompose(draft: StoryDraft, step: RecomposeStep): StoryDraft {
  const still = requireStill(draft, 'recompose');
  const composite = requireElement(draft, step.into);
  if (!canHaveChildren(composite.content)) throw new Error(`"recompose": "${step.into}" is a ${composite.content.kind}, which has no parts`);
  const isLast = ({ id, kind, states }: StoryDraft['snapshots'][number]): boolean => {
    if (id === still.snapshotId || kind === 'interim') return false;
    const box = resolveWorldStates(draft.elements, states)[step.into];
    return box != null && box.opacity > VISIBLE;
  };
  // After `back` the latest still is not the one the region left.
  const found = draft.snapshots.find(({ id }) => id === draft.departures[step.into]) ?? [...draft.snapshots].reverse().find(isLast);
  if (!found) throw new Error(`"recompose": "${step.into}" was never on screen`);
  const target = withRegionsBack(draft.elements, found, fullStates(draft));
  const maps = [...new Set([...(composite.content.kind === 'map' ? [step.into] : []), ...mapsShown(draft.elements, target.states)])];
  const parts = new Set(draft.elements.filter(({ parentId }) => parentId === step.into || (parentId !== undefined && maps.includes(parentId))).map(({ id }) => id));
  // Regions that stood off their map in that picture stand there again.
  const alone = new Set(regionsAlone(draft.elements, target.states));
  const restored: Record<string, ElementState> = {};
  for (const [id, state] of Object.entries(verbStates(draft.elements, target.states))) {
    if (!parts.has(id) || alone.has(id)) restored[id] = state;
  }
  const leaving = Object.entries(still.states)
    .filter(([id, box]) => box.opacity > VISIBLE && !parts.has(id) && (restored[id]?.opacity ?? 0) <= VISIBLE)
    .filter(([id]) => !isStrokeContent(requireElement(draft, id).content))
    .map(([id]) => id);
  const camera: Camera = cameraOrFrame(draft.frame, target.camera);
  const gone = exitStates(leaving, still.states, { to: 'place', style: 'fade' }, { camera: still.camera, boxOf: (id) => still.states[id] });
  const isFromCorner = [...parts].some((id) => isInCorner(draft.elements, fullStates(draft), id));
  const before = mapsAsBefore(draft.elements, maps, target, draft, draft.waiting[target.id] ?? draft);
  const picture = { title: step.title ?? target.title, states: { ...gone, ...restored }, inside: before.inside, looks: before.looks, park: before.park };
  const ready = withMapRegionsReady({ ...draft, held: before.held, faint: before.faint }, picture, [...alone]);
  return commitStill(ready, {
    ...picture,
    line: step.line,
    camera,
    ...(isFromCorner ? { timing: Object.fromEntries([...leaving.map((id) => [id, EXIT_WINDOW]), ...Object.keys(restored).filter((id) => !isVisible(still, id)).map((id) => [id, MAP_RETURNS])]) } : {}),
    move: { seconds: step.seconds ?? (isFromCorner ? CORNER_SECONDS : 1.4), ease: step.ease ?? (isFromCorner ? 'glide' : 'settle'), path: 'straight' },
  });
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
