import type { Size } from './arrange';
import { cameraOrFrame } from '../camera';
import { lineSegments } from '../speech';
import { validateProject } from '../validate';
import { resolveWorldStates } from '../nesting';
import { detachPlaced, verbStates, withChildren, withValues, type BoxRoom } from './children';
import { sizedIds, withCloseUps, withMapSizes } from './map-sizes';
import { keptBeside } from './map-corner';
import { asOneWithMaps, mapsAsBefore, mapsComing, mapsShown, regionsAlone, withComingLooks, withWholeMaps, type Waiting } from './map-return';
import { carriedLooks, faintLooks, mergedLooks, withLooks, withQuietLabels, type MapLook } from './map-look';
import {
  DEMO_FRAME,
  SCHEMA_VERSION,
  type Beat,
  type Camera,
  type Element,
  type ElementState,
  type Frame,
  type Project,
  type ProjectAssets,
  type Scene,
  type Snapshot,
  type SpeechSegment,
  type Theme,
  type TimingWindow,
  type Transition,
  type TransitionEase,
  type TransitionPath,
} from '../types';

/**
 * An immutable story draft. Each verb reads the current still and returns a new
 * draft with one more beat. `finishStory` turns the draft into a validated project.
 */

/** A picture the camera left, with what `back` needs to show it again as it was. */
export interface View {
  snapshotId: string;
  rooms: StoryDraft['rooms'];
  gone: StoryDraft['gone'];
  held: StoryDraft['held'];
  ordinary: StoryDraft['ordinary'];
  faint: StoryDraft['faint'];
  /** The content of every element then: boxes and cards may take another shape later, and lines may be added. */
  contents: Readonly<Record<string, Element['content']>>;
  /** Seconds the camera took to leave it, when `back` should take as long. Omitted: the usual time of `back`. */
  seconds?: number;
}

/** The picture playback holds after the last beat so far. `states` holds top-level elements only; children follow their parent. */
export interface Still {
  snapshotId: string;
  states: Record<string, ElementState>;
  camera: Camera;
}

export interface StoryDraft {
  id: string;
  title: string;
  frame: Frame;
  elements: readonly Element[];
  snapshots: readonly Snapshot[];
  transitions: readonly Transition[];
  segments: readonly SpeechSegment[];
  sceneIds: readonly string[];
  scenes: Readonly<Record<string, Scene>>;
  theme?: Theme;
  assets?: ProjectAssets;
  current: Still | null;
  /** Children of a composite that wait, hidden in their place, until `grow` reveals them. */
  held: ReadonlySet<string>;
  /** Children that left their group for good (`place`, `leaving`), and parts of a card that come later: it is laid out without them until a step brings them back. */
  gone: ReadonlySet<string>;
  /** The number each counted `stat` shows now (set by `count`). */
  values: Readonly<Record<string, number>>;
  /** How much room each box (a group the `boxes` verb placed) takes: see `BoxRoom`. Its children are laid out by it in every new still. */
  rooms: Readonly<Record<string, BoxRoom>>;
  /** The ordinary size on the frame of title elements that show larger now (`bigger`): the next picture starts from it. */
  ordinary: Readonly<Record<string, Size>>;
  /** Opacity other than 1 of regions, markers and labels on a map, until a step changes it. */
  faint: Readonly<Record<string, number>>;
  /** The pictures before each zoom and travel that `back` has not returned to yet, the latest last. */
  views: readonly View[];
  /** By map that is gone: the still from which a region left it last. `recompose` shows that picture again. */
  departures: Readonly<Record<string, string>>;
  /** By still: what waited and what was faint on it, for a map that comes back as it was there. */
  waiting: Readonly<Record<string, Waiting>>;
  /** Stills on which the map is tipped back only because a zoom raised its country. The tilt ends with the close view: a step that shows the whole map or opens the country lays it flat. */
  leaning: ReadonlySet<string>;
}

/** How the move into a still spends its time. Every verb has its own defaults. */
export interface Move {
  seconds?: number;
  ease?: TransitionEase;
  path?: TransitionPath;
}

export interface StartStoryOptions {
  id: string;
  /** Children of composites that stay hidden in their place until `grow` reveals them, e.g. list rows built one at a time. */
  revealLater?: readonly string[];
  /** Those among them that take no room until a `place` step brings them: a caption a card gets later. */
  withoutRoom?: readonly string[];
  title?: string;
  elements: Element[];
  frame?: Frame;
  theme?: Theme;
  assets?: ProjectAssets;
}

export interface CommitOptions {
  title: string;
  line: string;
  /** Seconds the still holds when its line is silent or short; omitted means the line's spoken length. */
  hold?: number;
  states: Record<string, ElementState>;
  camera: Camera;
  move: Required<Move>;
  kind?: 'key' | 'interim';
  parentSnapshotId?: string;
  /** Boxes the previous still gains for elements it did not have, so they enter from there. */
  park?: Record<string, ElementState>;
  /** Parked boxes are laid out in their room, so their title keeps its size as they enter. */
  isParkedInRoom?: boolean;
  /** A still the move crosses without holding, such as the camera landing before detail appears. */
  via?: { title: string; states: Record<string, ElementState>; camera: Camera; seconds: number };
  /** Per-element windows inside the move. Lines that retract or draw get defaults; these win. */
  timing?: Record<string, TimingWindow>;
  /** States of children in their parent, as shares of its box. They win over the place the parent gives them. */
  inside?: Readonly<Record<string, ElementState>>;
  /** New looks of maps, regions and their labels. The others look as on the still before. */
  looks?: Readonly<Record<string, MapLook>>;
  /** Whether the tilt of the new still goes with a close view (`StoryDraft.leaning`). Omitted: as on the still before. */
  isLeaning?: boolean;
}

const VISIBLE = 0.01;
const LINK_HIDDEN: ElementState = { x: 0, y: 0, width: 0, height: 0, opacity: 1, draw: 0 };
const LINK_DRAWN: ElementState = { x: 0, y: 0, width: 0, height: 0, opacity: 1, draw: 1 };
/** A line that loses an end retracts early in the move; a new line draws once its ends have landed. */
export const RETRACT_WINDOW: TimingWindow = { start: 0, end: 0.35 };
export const DRAW_WINDOW: TimingWindow = { start: 0.6, end: 1 };

export function startStory(options: StartStoryOptions): StoryDraft {
  const ids = new Set<string>();
  for (const element of options.elements) {
    if (ids.has(element.id)) throw new Error(`Element id "${element.id}" is repeated`);
    ids.add(element.id);
  }
  return {
    id: options.id,
    title: options.title ?? options.id,
    frame: options.frame ?? DEMO_FRAME,
    elements: options.elements,
    snapshots: [],
    transitions: [],
    segments: [],
    sceneIds: [],
    scenes: {},
    ...(options.theme ? { theme: options.theme } : {}),
    ...(options.assets ? { assets: options.assets } : {}),
    current: null,
    held: new Set(options.revealLater ?? []),
    gone: new Set(options.withoutRoom ?? []),
    values: {},
    rooms: {},
    ordinary: {},
    faint: {},
    views: [],
    departures: {},
    waiting: {},
    leaning: new Set(),
  };
}

/** Begin a part of the storyline. Following beats belong to it. */
export function openScene(draft: StoryDraft, title: string): StoryDraft {
  const id = `${draft.id}-scene-${draft.sceneIds.length + 1}`;
  return {
    ...draft,
    sceneIds: [...draft.sceneIds, id],
    scenes: { ...draft.scenes, [id]: { id, title, beats: [] } },
  };
}

/** The window the audience sees now: the current still's camera, or the whole frame. */
export function currentCamera(draft: StoryDraft): Camera {
  return draft.current?.camera ?? cameraOrFrame(draft.frame, undefined);
}

export function requireElement(draft: StoryDraft, id: string): Element {
  const element = draft.elements.find((item) => item.id === id);
  if (!element) throw new Error(`Unknown element "${id}"`);
  return element;
}

export function isVisible(still: Still | null, id: string): boolean {
  const state = still?.states[id];
  return state != null && state.opacity > VISIBLE;
}

/** Whether the map on screen is tipped back only for the country that the view is close to. */
export const isLeaning = (draft: StoryDraft): boolean => draft.current !== null && draft.leaning.has(draft.current.snapshotId);

export function requireStill(draft: StoryDraft, verb: string): Still {
  if (!draft.current) throw new Error(`"${verb}" needs an opening still first`);
  return draft.current;
}

/**
 * Lets a verb act on elements inside a composite. Each named child that is on
 * screen inside its parent joins the current still as a detached element at its
 * world box, so the verb can move it like any top-level element. From then on it
 * no longer follows its parent (until `recompose`).
 */
export function liftNested(draft: StoryDraft, ids: readonly string[]): StoryDraft {
  const current = draft.current;
  if (!current) return draft;
  const snapshot = draft.snapshots.find((item) => item.id === current.snapshotId);
  if (!snapshot) return draft;
  let world: Record<string, ElementState> | null = null;
  const lifted: Record<string, ElementState> = {};
  for (const id of ids) {
    const element = draft.elements.find((item) => item.id === id);
    if (element?.parentId == null || current.states[id]) continue;
    world ??= resolveWorldStates(draft.elements, snapshot.states);
    const box = world[id];
    if (!box || box.opacity <= VISIBLE) continue;
    // On its own, the camera is not close to it on its map any more.
    const { closeUp: _closeUp, ...own } = box;
    lifted[id] = { ...own, detached: true };
  }
  if (Object.keys(lifted).length === 0) return draft;
  return { ...draft, current: { ...current, states: { ...current.states, ...lifted } } };
}

/** Every state of the current still, attached children included. */
export function fullStates(draft: StoryDraft): Record<string, ElementState> {
  return previousStates(draft) ?? {};
}

/** A text is typed in, and a number counts up, on the still where it first shows; later stills show it whole. */
function typedOnce(draft: StoryDraft, states: Record<string, ElementState>): Record<string, ElementState> {
  const before = draft.current?.states ?? {};
  const next = { ...states };
  for (const [id, state] of Object.entries(states)) {
    if ((state.typing || state.counting) && (before[id]?.opacity ?? 0) > VISIBLE) {
      next[id] = Object.fromEntries(Object.entries(state).filter(([key]) => key !== 'typing' && key !== 'counting')) as unknown as ElementState;
    }
  }
  return next;
}

/** The draft as it goes on from a still: what waits there, and no picture to return to for the maps that show. */
function onStill(draft: StoryDraft, current: Still): StoryDraft {
  const shown = mapsShown(draft.elements, current.states);
  return {
    ...draft,
    current,
    waiting: { ...draft.waiting, [current.snapshotId]: { held: draft.held, faint: draft.faint } },
    departures: Object.fromEntries(Object.entries(draft.departures).filter(([mapId]) => !shown.includes(mapId))),
  };
}

/** The snapshot with these states. The same one when nothing changes. */
export const withStates = (snapshot: Snapshot, states: Record<string, ElementState>): Snapshot => (states === snapshot.states ? snapshot : { ...snapshot, states });

/** Seconds of the move into a still on which regions wait on their hidden map. */
const WAITING_SECONDS = 0.1;

/**
 * The draft for a new still with maps that come back. Their regions that faded elsewhere, such
 * as in a corner where another took their place, first go to their places on the hidden map, in
 * a moment without a word. Else they would fly in while they appear. So do the regions in
 * `alone`, to their places off the map. Nothing on screen changes in that moment: only what
 * comes takes its new look. Unchanged when no region is elsewhere.
 */
export function withMapRegionsReady(draft: StoryDraft, options: Pick<CommitOptions, 'title' | 'states' | 'inside' | 'looks' | 'park'>, alone: readonly string[] = []): StoryDraft {
  const { current } = draft;
  const found = current && mapsComing(draft.elements, fullStates(draft), options.states, alone);
  if (!current || !found) return draft;
  const { maps, away, coming } = found;
  const now = draft.waiting[current.snapshotId] ?? draft;
  const ofComing = <T>(all: Readonly<Record<string, T>> = {}): Record<string, T> => Object.fromEntries(Object.entries(all).filter(([id]) => coming.has(id)));
  const others = <T>(all: Readonly<Record<string, T>>): Record<string, T> => Object.fromEntries(Object.entries(all).filter(([id]) => !coming.has(id)));
  const held = new Set([...[...draft.held].filter((id) => coming.has(id)), ...[...now.held].filter((id) => !coming.has(id))]);
  const ready = commitStill({ ...draft, held, faint: { ...others(now.faint), ...ofComing(draft.faint) } }, {
    title: `${options.title} · next`,
    line: '',
    hold: 0,
    kind: 'interim',
    states: {
      ...Object.fromEntries(Object.entries(current.states).filter(([id]) => !away.has(id))),
      ...Object.fromEntries([...maps, ...found.alone].map((id) => [id, { ...(options.park?.[id] ?? (options.states[id] as ElementState)), opacity: 0 }])),
    },
    inside: ofComing(options.inside),
    looks: ofComing(options.looks),
    camera: current.camera,
    move: { seconds: WAITING_SECONDS, ease: 'linear', path: 'straight' },
  });
  // The names of a map that comes in quiet wait from here on.
  return { ...ready, held: new Set([...draft.held, ...[...ready.held].filter((id) => !held.has(id))]), faint: draft.faint };
}

/** The same, with the maps that wait hidden on the still before at full strength and in the colours they come with, so that each comes as one. */
function withMapsReady(draft: StoryDraft, options: CommitOptions): StoryDraft {
  const ready = withMapRegionsReady(draft, options);
  const still = previousStill(ready);
  if (!still) return ready;
  const from = new Set(ready.transitions.filter(({ toSnapshotId }) => toSnapshotId === still.id).map(({ fromSnapshotId }) => fromSnapshotId));
  const seen = new Set([still, ...ready.snapshots.filter(({ id }) => from.has(id))].flatMap(({ states }) => mapsShown(ready.elements, states)));
  const unseen = mapsShown(ready.elements, options.states).filter((id) => !seen.has(id));
  const states = withComingLooks(ready.elements, asOneWithMaps(ready.elements, still.states, options.states), unseen, options.looks ?? {});
  return states === still.states ? ready : { ...ready, snapshots: ready.snapshots.map((each) => (each.id === still.id ? withStates(each, states) : each)) };
}

/** The same before an earlier still shows again, with its maps as they are there. */
export function withMapRegionsReadyFor(draft: StoryDraft, target: Snapshot): StoryDraft {
  const { held, faint, ...as } = mapsAsBefore(draft.elements, mapsShown(draft.elements, target.states), target, draft, draft.waiting[target.id] ?? draft);
  const ready = withMapRegionsReady({ ...draft, held, faint }, { title: target.title, states: target.states, ...as }, regionsAlone(draft.elements, target.states));
  return { ...ready, held: draft.held, faint: draft.faint };
}

/** Add a still, the move into it, and a beat that holds it while `line` is spoken. A map that comes in is whole, whatever region has left it before. */
export function commitStill(start: StoryDraft, asked: CommitOptions): StoryDraft {
  const options = { ...asked, states: withWholeMaps(start.elements, asked.states, fullStates(start)) };
  const before = withMapsReady(start, options);
  const draft = { ...before, held: withQuietLabels(before.elements, { ...options.states, ...options.inside }, previousStates(before), before.held) };
  const sceneId = lastSceneId(draft);
  const valued = withValues(
    draft.elements,
    withChildren(draft.elements, placedStates(draft, typedOnce(draft, options.states), options.inside), draft.held, draft.rooms, draft.gone),
    draft.values,
  );
  const placed = onMaps(draft, valued, mergedLooks(standingLooks(draft), options.looks ?? {}), options.camera);
  const states = retracting(draft, withLinks(draft.elements, placed, draft.held, options.camera));
  const timing = { ...linkTiming(draft, states), ...(options.timing ?? {}) };
  let snapshots = parked(draft, states, options.park ?? {}, options.isParkedInRoom === true, options.looks);
  const via = draft.current && options.via ? viaSnapshot(draft, options.via, snapshots.length + 1) : null;
  if (via) snapshots = [...snapshots, via];
  const snapshotId = `${draft.id}-s${snapshots.length + 1}`;
  const snapshot: Snapshot = {
    id: snapshotId,
    title: options.title,
    ...(options.kind === 'interim' ? { kind: 'interim' as const } : {}),
    ...(options.parentSnapshotId ? { parentSnapshotId: options.parentSnapshotId } : {}),
    states,
    camera: options.camera,
  };
  const transitions: Transition[] = draft.current
    ? [
        ...draft.transitions,
        {
          id: `${draft.id}-tx-${draft.transitions.length + 1}`,
          fromSnapshotId: draft.current.snapshotId,
          toSnapshotId: snapshotId,
          durationSeconds: options.move.seconds,
          ease: options.move.ease,
          path: options.move.path,
          ...(via && options.via ? { via: [{ snapshotId: via.id, durationSeconds: options.via.seconds }] } : {}),
          ...(Object.keys(timing).length > 0 ? { timing } : {}),
        },
      ]
    : [...draft.transitions];
  const isTipped = Object.values(states).some(({ tilt }) => tilt !== undefined);
  const leaning = isTipped && (options.isLeaning ?? isLeaning(draft)) ? new Set([...draft.leaning, snapshotId]) : draft.leaning;
  const next = { ...draft, snapshots: [...snapshots, snapshot], transitions, leaning };
  return onStill(addBeat(next, sceneId, snapshotId, options.line, options.hold), { snapshotId, states: verbStates(draft.elements, states), camera: options.camera });
}

/** What a verb places, with the children whose place in their parent is given or stays as it is: a name beside a country in a corner. */
function placedStates(draft: StoryDraft, states: Record<string, ElementState>, inside: Readonly<Record<string, ElementState>> = {}): Record<string, ElementState> {
  const placed = detachPlaced(draft.elements, states);
  return { ...keptBeside(draft.elements, previousStates(draft), placed), ...placed, ...inside };
}

/** The states with the looks of maps and their parts, and with what is as large on the frame at every zoom sized for this camera. */
const onMaps = (draft: StoryDraft, states: Record<string, ElementState>, looks: Readonly<Record<string, MapLook>>, camera: Camera): Record<string, ElementState> =>
  withMapSizes(draft.elements, withCloseUps(draft.elements, withLooks(draft.elements, states, looks, camera), previousStill(draft), camera, draft.frame), draft.held, camera, draft.frame);

/** How maps and their parts look until a step changes it: as on the still before, and faint where `faint` says so. */
const standingLooks = (draft: StoryDraft): Record<string, MapLook> =>
  mergedLooks(carriedLooks(draft.elements, previousStates(draft), draft.held), faintLooks(draft.faint, previousStates(draft), draft.held));

/** The line of a still and how long it holds: a step without a line does not hold at all. */
export const spoken = (line: string | undefined): Pick<CommitOptions, 'line' | 'hold'> => (line === undefined ? { line: '', hold: 0 } : { line });

/** A beat that goes back to an earlier still, reusing that snapshot rather than copying it. */
export function returnTo(draft: StoryDraft, snapshotId: string, line: string, move: Required<Move>, timing?: Record<string, TimingWindow>): StoryDraft {
  const from = requireStill(draft, 'return');
  const target = draft.snapshots.find((item) => item.id === snapshotId);
  if (!target) throw new Error(`Unknown snapshot "${snapshotId}"`);
  if (from.snapshotId === snapshotId) throw new Error(`Already on "${snapshotId}"`);
  return goTo(draft, target, { line, move, ...(timing ? { timing } : {}) });
}

/** A beat on a still the draft has already, and the move into it. */
export function goTo(
  draft: StoryDraft,
  target: Snapshot,
  options: Pick<CommitOptions, 'line' | 'hold'> & { move: Required<Move>; timing?: Record<string, TimingWindow> },
): StoryDraft {
  const from = requireStill(draft, 'return');
  const { line, hold, move, timing = {} } = options;
  const exists = draft.transitions.some(
    (item) => item.fromSnapshotId === from.snapshotId && item.toSnapshotId === target.id,
  );
  const transitions = exists
    ? draft.transitions
    : [
        ...draft.transitions,
        {
          id: `${draft.id}-tx-${draft.transitions.length + 1}`,
          fromSnapshotId: from.snapshotId,
          toSnapshotId: target.id,
          durationSeconds: move.seconds,
          ease: move.ease,
          path: move.path,
          ...(Object.keys(timing).length > 0 ? { timing } : {}),
        },
      ];
  return onStill(addBeat({ ...draft, transitions, held: withoutDrawn(draft.held, target.states) }, lastSceneId(draft), target.id, line, hold), {
    snapshotId: target.id,
    states: verbStates(draft.elements, target.states),
    camera: cameraOrFrame(draft.frame, target.camera),
  });
}

/** The draft with the picture on screen remembered for `back`. Zoom and travel do this before anything fades. */
export function withView(draft: StoryDraft, seconds?: number): StoryDraft {
  const { snapshotId } = requireStill(draft, 'back');
  const contents = Object.fromEntries(draft.elements.map(({ id, content }) => [id, content]));
  return { ...draft, views: [...draft.views, { snapshotId, rooms: draft.rooms, gone: draft.gone, held: draft.held, ordinary: draft.ordinary, faint: draft.faint, contents, ...(seconds === undefined ? {} : { seconds }) }] };
}

/** What is still held back on a still that shows again: not the lines it draws. */
function withoutDrawn(held: ReadonlySet<string>, states: Record<string, ElementState>): ReadonlySet<string> {
  return new Set([...held].filter((id) => (states[id]?.draw ?? 0) <= VISIBLE));
}

/** The finished project. Throws with every issue when the draft would not play. */
export function finishStory(draft: StoryDraft): Project {
  const project: Project = {
    schemaVersion: SCHEMA_VERSION,
    frame: draft.frame,
    speech: { segments: [...draft.segments] },
    story: {
      id: `story-${draft.id}`,
      elements: [...draft.elements],
      snapshots: [...draft.snapshots],
      sceneIds: [...draft.sceneIds],
      scenes: { ...draft.scenes },
      transitions: [...draft.transitions],
    },
    ...(draft.theme ? { theme: draft.theme } : {}),
    ...(draft.assets ? { assets: draft.assets } : {}),
  };
  const result = validateProject(project);
  if (!result.ok) throw new Error(`Story "${draft.id}" is not valid:\n${result.issues.join('\n')}`);
  return project;
}

function lastSceneId(draft: StoryDraft): string {
  const sceneId = draft.sceneIds[draft.sceneIds.length - 1];
  if (!sceneId) throw new Error('Open a scene before adding beats');
  return sceneId;
}

/** A beat with its line. A line break in it starts a further segment, spoken while the picture stays; `hold` is the length of the first one. */
function addBeat(draft: StoryDraft, sceneId: string, snapshotId: string, line: string, hold?: number): StoryDraft {
  const scene = draft.scenes[sceneId];
  if (!scene) throw new Error(`Unknown scene "${sceneId}"`);
  const count = draft.segments.length + 1;
  const [text = '', ...further] = lineSegments(line);
  const segment: SpeechSegment = { id: `${draft.id}-seg-${count}`, text, ...(hold != null ? { durationSeconds: hold } : {}) };
  const more = further.map((each, index): SpeechSegment => ({ id: `${draft.id}-seg-${count + 1 + index}`, text: each }));
  const beat: Beat = {
    id: `${draft.id}-beat-${count}`,
    snapshotId,
    speechSegmentId: segment.id,
    ...(more.length > 0 ? { moreSegmentIds: more.map(({ id }) => id) } : {}),
  };
  return {
    ...draft,
    segments: [...draft.segments, segment, ...more],
    scenes: { ...draft.scenes, [sceneId]: { ...scene, beats: [...scene.beats, beat] } },
  };
}

/** The previous still gains entry boxes for elements it lacks. Earlier stills are never moved. */
function parked(draft: StoryDraft, states: Record<string, ElementState>, park: Record<string, ElementState>, isInRoom: boolean, looks: Readonly<Record<string, MapLook>> = {}): Snapshot[] {
  const fromId = draft.current?.snapshotId;
  if (!fromId) return [...draft.snapshots];
  const links = linkEntries(draft.elements, states);
  return draft.snapshots.map((snapshot) => {
    if (snapshot.id !== fromId) return snapshot;
    // Only for what enters: one already on this still keeps its children where they are.
    const rooms = isInRoom ? Object.fromEntries(Object.entries(draft.rooms).filter(([id]) => park[id] && !snapshot.states[id])) : {};
    const added: Record<string, ElementState> = {};
    for (const [id, box] of Object.entries({ ...park, ...links })) {
      if (!snapshot.states[id]) added[id] = box;
    }
    if (Object.keys(added).length === 0) return snapshot;
    const filled = withChildren(draft.elements, { ...snapshot.states, ...detachPlaced(draft.elements, added) }, draft.held, rooms, draft.gone);
    const valued = withValues(draft.elements, onlyEntering(draft.elements, filled, snapshot.states, added), { ...draft.values, ...ownValues(snapshot.states) });
    const placed = onMaps(draft, valued, mergedLooks(carriedLooks(draft.elements, snapshot.states, draft.held), looksOfEntering(draft.elements, added, looks, snapshot.states)), cameraOrFrame(draft.frame, snapshot.camera));
    return { ...snapshot, states: { ...placed, ...ownOnMaps(draft.elements, snapshot.states) } };
  });
}

/** The new looks of maps that enter, and of their parts: they wait with them, so a map comes in as it will look. Not of a part that is there already, such as a country in a corner. */
function looksOfEntering(elements: readonly Element[], added: Readonly<Record<string, ElementState>>, looks: Readonly<Record<string, MapLook>>, there: Readonly<Record<string, ElementState>>): Record<string, MapLook> {
  const by = new Map(elements.map((element) => [element.id, element]));
  const enters = (id: string | undefined): boolean => {
    const element = id === undefined ? undefined : by.get(id);
    return element !== undefined && ((element.content.kind === 'map' && added[element.id] !== undefined) || enters(element.parentId));
  };
  return Object.fromEntries(Object.entries(looks).filter(([id]) => !there[id] && enters(id)));
}

/** The numbers of the stats a still has. It keeps them: after `back`, the latest `count` may belong to a later still. */
function ownValues(states: Record<string, ElementState>): Record<string, number> {
  return Object.fromEntries(Object.entries(states).flatMap(([id, { value }]) => (value === undefined ? [] : [[id, value]])));
}

/** The states a still has of markers and of the labels on its maps. It keeps them: what waits and what shows there is not up to the step that comes after it. */
function ownOnMaps(elements: readonly Element[], states: Record<string, ElementState>): Record<string, ElementState> {
  const sized = sizedIds(elements);
  return Object.fromEntries(Object.entries(states).filter(([id]) => sized.has(id)));
}

/**
 * Without the children that the still lacks of a box it already has: they may have
 * been taken out of it on purpose, to fade before they move.
 */
function onlyEntering(
  elements: readonly Element[],
  filled: Record<string, ElementState>,
  before: Record<string, ElementState>,
  added: Record<string, ElementState>,
): Record<string, ElementState> {
  const parentOf = new Map(elements.map(({ id, parentId }) => [id, parentId]));
  const enters = (id: string | undefined): boolean => id != null && !before[id] && (added[id] != null || enters(parentOf.get(id)));
  return Object.fromEntries(Object.entries(filled).filter(([id]) => before[id] || enters(id)));
}

/**
 * Connectors whose ends both show are drawn; one that is new draws on from its start.
 * An end may be a nested element: it shows when its world box does.
 */
function withLinks(
  elements: readonly Element[],
  states: Record<string, ElementState>,
  held: ReadonlySet<string>,
  camera: Camera,
): Record<string, ElementState> {
  const next: Record<string, ElementState> = {};
  for (const [id, box] of Object.entries(states)) {
    if (elements.find((item) => item.id === id)?.content.kind !== 'connector') next[id] = box;
  }
  const world = resolveWorldStates(elements, next);
  for (const element of elements) {
    const content = element.content;
    if (content.kind !== 'connector' || held.has(element.id)) continue;
    const from = world[content.fromId];
    const to = world[content.toId];
    if (!from || !to || from.opacity <= VISIBLE || to.opacity <= VISIBLE) continue;
    // Design rule: a still never shows a line that leads off screen.
    if (inWindow(from, camera) !== inWindow(to, camera)) continue;
    // A line is as dim as its dimmer end.
    const opacity = Math.min(from.opacity, to.opacity);
    next[element.id] = opacity < 1 ? { ...LINK_DRAWN, opacity } : LINK_DRAWN;
  }
  return next;
}

/** An end counts as on screen when its centre is inside the camera window. */
function inWindow(box: ElementState, camera: Camera): boolean {
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  return x >= camera.x && x <= camera.x + camera.width && y >= camera.y && y <= camera.y + camera.height;
}

/** A line drawn on the current still whose end is now hidden retracts instead of fading, as dim as it was. */
function retracting(draft: StoryDraft, states: Record<string, ElementState>): Record<string, ElementState> {
  const before = previousStates(draft);
  if (!before) return states;
  const next = { ...states };
  for (const element of draft.elements) {
    if (element.content.kind !== 'connector' || next[element.id]) continue;
    const was = before[element.id];
    if (was && (was.draw ?? 0) > VISIBLE) next[element.id] = { ...LINK_HIDDEN, opacity: was.opacity };
  }
  return next;
}

function linkTiming(draft: StoryDraft, states: Record<string, ElementState>): Record<string, TimingWindow> {
  const before = previousStates(draft);
  if (!before) return {};
  const timing: Record<string, TimingWindow> = {};
  for (const element of draft.elements) {
    if (element.content.kind !== 'connector') continue;
    const was = (before[element.id]?.draw ?? 0) > VISIBLE;
    const is = (states[element.id]?.draw ?? 0) > VISIBLE;
    if (was && !is) timing[element.id] = RETRACT_WINDOW;
    if (!was && is) timing[element.id] = DRAW_WINDOW;
  }
  return timing;
}

/** Every state of the still being left, children included. */
function previousStates(draft: StoryDraft): Record<string, ElementState> | undefined {
  return previousStill(draft)?.states ?? draft.current?.states;
}

const previousStill = (draft: StoryDraft): Snapshot | undefined => draft.snapshots.find(({ id }) => id === draft.current?.snapshotId);

function linkEntries(elements: readonly Element[], states: Record<string, ElementState>): Record<string, ElementState> {
  const entries: Record<string, ElementState> = {};
  for (const element of elements) {
    if (element.content.kind === 'connector' && states[element.id]) entries[element.id] = LINK_HIDDEN;
  }
  return entries;
}

function viaSnapshot(
  draft: StoryDraft,
  via: NonNullable<CommitOptions['via']>,
  index: number,
): Snapshot {
  return {
    id: `${draft.id}-s${index}`,
    title: via.title,
    kind: 'interim',
    states: withLinks(
      draft.elements,
      onMaps(
        draft,
        withValues(draft.elements, withChildren(draft.elements, placedStates(draft, via.states), draft.held, draft.rooms, draft.gone), draft.values),
        standingLooks(draft),
        via.camera,
      ),
      draft.held,
      via.camera,
    ),
    camera: via.camera,
  };
}
