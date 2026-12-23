import { cameraOrFrame } from './camera';
import { isStrokeContent } from './kinds';
import { lettersBox } from './maps/label-size';
import { viewOfMap } from './maps/half';
import { seenBoxes } from './maps/tilt';
import { isAttached, resolveWorldStates } from './nesting';
import { isSpeakerOnly } from './staging/types';
import { frameOfViewport, viewFrame, viewOf } from './staging/viewport';
import type { Camera, Element, ElementState, Frame, Project, Snapshot } from './types';
import { displayName } from './verbs/children';

/** An end counts as on screen when its centre is inside the camera window. */
function centreInside(box: ElementState, camera: Camera): boolean {
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  return x >= camera.x && x <= camera.x + camera.width && y >= camera.y && y <= camera.y + camera.height;
}

/**
 * Design rule: a still never shows a line that leads off screen. A connector
 * drawn on a still must have both ends inside the camera window, or neither.
 * The script builder never draws such a line; this checks hand-made projects.
 * A picture that the speaker fills is left out.
 * Returns one message per still and connector that breaks the rule.
 */
export function offFrameConnectors(project: Project): string[] {
  const { elements, snapshots } = project.story;
  const connectors = elements.filter((element) => element.content.kind === 'connector');
  if (connectors.length === 0) return [];
  const issues: string[] = [];
  for (const snapshot of snapshots) {
    if (isSpeakerOnly(snapshot)) continue;
    const { camera, viewport } = viewOf(project, snapshot);
    const world = seenBoxes(elements, resolveWorldStates(elements, snapshot.states), camera, frameOfViewport(viewport, project.frame));
    for (const connector of connectors) {
      if (connector.content.kind !== 'connector' || (snapshot.states[connector.id]?.draw ?? 0) <= 0) continue;
      const from = world[connector.content.fromId];
      const to = world[connector.content.toId];
      if (!from || !to || from.opacity <= 0 || to.opacity <= 0) continue;
      const fromIn = centreInside(from, camera);
      const toIn = centreInside(to, camera);
      if (fromIn === toIn) continue;
      const outside = fromIn ? connector.content.toId : connector.content.fromId;
      issues.push(`snapshot "${snapshot.id}": line "${connector.id}" leads to "${outside}", which is outside the frame`);
    }
  }
  return issues;
}

/** What is wrong with a still as a picture: two elements on top of each other, or one that sticks out of the view. */
export interface PictureIssue {
  kind: 'overlap' | 'cut-off';
  ids: string[];
  /** 0 to 1: how much of the smaller box is covered, or of the box lies outside the view. */
  share: number;
}

/** Sharing up to this much of a box is not an issue. */
const TOLERATED_SHARE = 0.05;
const VISIBLE = 0.01;
/** A group at least this many times larger than an element wholly on it is its container. */
const CONTAINER_RATIO = 3;
/** Kinds made to lie behind others. */
export const BACKDROPS: ReadonlySet<string> = new Set(['plate', 'lane', 'shape', 'map', 'drawing']);

/**
 * Elements of a still that overlap or are cut off by the view, judged by their boxes.
 * Lines and backdrops are fine anywhere, and so are an element and its own parts,
 * an element that lies wholly on a much larger group (the group is its container, like a
 * column of a board), and one that covers the whole view (the camera zoomed into it). The boxes of a map's
 * regions overlap by nature and do not count, but their labels do, and so do markers and
 * theirs, at their places on a tilted map. Of a label on a map only the letters count: names of neighbours may share air.
 * `frame`: what the camera fills (`viewFrame` of a picture). `only`: report an issue only when it involves one of these ids.
 */
export function pictureIssues(
  elements: readonly Element[],
  still: Pick<Snapshot, 'states' | 'camera'>,
  frame: Frame,
  only?: ReadonlySet<string>,
): PictureIssue[] {
  const camera = cameraOrFrame(frame, still.camera);
  const placed = placedBoxes(elements, still.states, camera, frame);
  const ancestors = new Map(placed.map(({ id }) => [id, ancestorsOf(elements, id)]));
  const kinds = new Map(elements.map((element) => [element.id, element.content.kind]));
  const boxes = new Map(placed.map(({ id, box }) => [id, box]));
  const holds = (outer: string, inner: string): boolean => {
    const [a, b] = [boxes.get(outer), boxes.get(inner)];
    return kinds.get(outer) === 'group' && a !== undefined && b !== undefined && areaOf(a) >= areaOf(b) * CONTAINER_RATIO && sharedArea(a, b, camera) >= areaOf(b) * 0.95;
  };
  const isRelated = (a: string, b: string): boolean => Boolean(ancestors.get(a)?.has(b) || ancestors.get(b)?.has(a)) || isOneLabel(elements, a, b) || holds(a, b) || holds(b, a);
  const overlaps = placed.flatMap((first, index) =>
    placed.slice(index + 1).flatMap((second): PictureIssue[] => {
      const share = sharedArea(first.box, second.box, camera) / Math.min(areaOf(first.box), areaOf(second.box));
      return share > TOLERATED_SHARE && !isRelated(first.id, second.id) ? [{ kind: 'overlap', ids: [first.id, second.id], share }] : [];
    }),
  );
  const cut = placed.flatMap(({ id, box, view }): PictureIssue[] => {
    const share = 1 - sharedArea(box, box, view) / areaOf(box);
    return share > TOLERATED_SHARE ? [{ kind: 'cut-off', ids: [id], share }] : [];
  });
  return [...overlaps, ...cut].filter((issue) => !only || issue.ids.some((id) => only.has(id)));
}

/** An issue in words, with the elements' names. */
export function describeIssue(elements: readonly Element[], issue: PictureIssue): string {
  const names = issue.ids.map((id) => `"${displayName(elements, id)}"`);
  const share = `${Math.round(issue.share * 100)}%`;
  return issue.kind === 'overlap' ? `${names.join(' and ')} overlap by ${share}` : `${names[0] ?? ''} is ${share} outside the view`;
}

/**
 * The issues of the key snapshots of a whole project. A box with less than half of it
 * in view is a neighbour left behind by a zoom or a travel, so it does not count as cut off.
 * Each picture is judged in its own viewport; one that the speaker fills is left out.
 */
export function keySnapshotIssues(project: Project): Array<{ snapshot: Snapshot; issue: PictureIssue }> {
  const { elements, snapshots } = project.story;
  return snapshots
    .filter((snapshot) => snapshot.kind !== 'interim' && !isSpeakerOnly(snapshot))
    .flatMap((snapshot) =>
      pictureIssues(elements, snapshot, viewFrame(project, snapshot))
        .filter((issue) => issue.kind === 'overlap' || issue.share <= 0.5)
        .map((issue) => ({ snapshot, issue })),
    );
}

/** Warnings for a whole project: the issues of its key snapshots, in words. */
export function crowdedSnapshots(project: Project): string[] {
  return keySnapshotIssues(project).map(({ snapshot, issue }) => `snapshot "${snapshot.id}" (${snapshot.title}): ${describeIssue(project.story.elements, issue)}`);
}

/** The region an element is a label of. */
function labelledRegion(elements: readonly Element[], element: Element | undefined): string | undefined {
  const parent = element?.parentId == null ? undefined : elements.find(({ id }) => id === element.parentId);
  return parent?.content.kind === 'map-region' ? parent.id : undefined;
}

/** The name and the figure of one region or one marker: they share a little by design. */
function isOneLabel(elements: readonly Element[], a: string, b: string): boolean {
  if (elements.some(({ content }) => content.kind === 'marker' && [content.nameId, content.figureId].includes(a) && [content.nameId, content.figureId].includes(b))) return true;
  const region = labelledRegion(elements, elements.find(({ id }) => id === a));
  return region !== undefined && region === labelledRegion(elements, elements.find(({ id }) => id === b));
}

/** The markers of maps, and their labels. */
const markerParts = (elements: readonly Element[]): ReadonlySet<string | undefined> =>
  new Set(elements.flatMap(({ id, content }) => (content.kind === 'marker' ? [id, content.nameId, content.figureId] : [])));

/** World boxes, as they are seen, of what stands on its own in the view: top-level elements, parts out of their composite, and labels and markers on a map. */
function placedBoxes(elements: readonly Element[], states: Readonly<Record<string, ElementState>>, camera: Camera, frame: Frame): Array<{ id: string; box: ElementState; view: Rect }> {
  const world = seenBoxes(elements, resolveWorldStates(elements, states), camera, frame);
  const onMap = markerParts(elements);
  return elements.flatMap((element) => {
    const box = world[element.id];
    const isMapLabel = element.content.kind === 'text' && (onMap.has(element.id) || labelledRegion(elements, element) !== undefined);
    const isFree = !isAttached(element, states[element.id]) || onMap.has(element.id) || isMapLabel;
    if (!box || !isFree || isStrokeContent(element.content) || BACKDROPS.has(element.content.kind)) return [];
    // What is on a map in one half of the view is cut off with it at the middle.
    const view = isMapLabel || onMap.has(element.id) ? viewOfMap(camera, mapOf(elements, element, world)?.half) : camera;
    const inView = sharedArea(box, box, view);
    const coversView = inView >= areaOf(camera) * (1 - 1e-6);
    return box.opacity > VISIBLE && inView > 0 && !coversView ? [{ id: element.id, box: isMapLabel && element.content.kind === 'text' ? lettersBox(box, element.content.lines) : box, view }] : [];
  });
}

/** The map that an element is a part of, at any depth. */
function mapOf(elements: readonly Element[], { parentId }: Element, world: Readonly<Record<string, ElementState>>): ElementState | undefined {
  const parent = elements.find(({ id }) => id === parentId);
  return parent && (parent.content.kind === 'map' ? world[parent.id] : mapOf(elements, parent, world));
}

function ancestorsOf(elements: readonly Element[], id: string): ReadonlySet<string> {
  const parent = elements.find((element) => element.id === id)?.parentId;
  return parent == null ? new Set() : new Set([parent, ...ancestorsOf(elements, parent)]);
}

type Rect = Pick<ElementState, 'x' | 'y' | 'width' | 'height'>;

const areaOf = (box: Rect): number => box.width * box.height;

/** The area two boxes share inside the view. */
function sharedArea(a: Rect, b: Rect, view: Rect): number {
  const across = Math.min(a.x + a.width, b.x + b.width, view.x + view.width) - Math.max(a.x, b.x, view.x);
  const down = Math.min(a.y + a.height, b.y + b.height, view.y + view.height) - Math.max(a.y, b.y, view.y);
  return across > 0 && down > 0 ? across * down : 0;
}
