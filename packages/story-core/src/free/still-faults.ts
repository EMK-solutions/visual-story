import { estimateMeasurer, measureStyle, measuringFor, type Measuring, type TextMeasurer } from '../measure';
import { resolveWorldStates } from '../nesting';
import { bodyLines, twoLineFits, wrappedBodyLines } from '../text-lines';
import { TEXT_STYLES, textKindOf } from '../text-styles';
import { isSpeakerOnly } from '../staging/types';
import { isSameSize, viewOf } from '../staging/viewport';
import type { Element, ElementState, Frame, Project, Snapshot, ViewBox } from '../types';
import { outputBox } from '../staging/boxes';
import { seenElements, type PanelRooms } from './design-faults';
import { growingTypes } from './panel-types';

/**
 * Checks of every still of a free answer, key and interim: a camera keeps the shape of the picture's viewport, no text
 * stands on another text or an icon (sizes as seen, in design pixels of the viewport), a two-line text needs no third line and a
 * body's lines fit its resting box (world boxes, TM P6.3). A picture that the speaker fills is not judged.
 */

/** A camera's height may differ from its width × the viewport's shape by this many world units. */
const CAMERA_SHAPE_TOLERANCE = 1;
/** Two boxes overlap when they share more than this share of the smaller one. */
const TEXT_OVERLAP_SHARE = 0.2;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The stills whose elements are seen: all but those the speaker fills. */
const judgedStills = (project: Project): Snapshot[] => project.story.snapshots.filter((snapshot) => !isSpeakerOnly(snapshot));

const nameOf = (snapshot: Snapshot): string => `Picture "${snapshot.title || snapshot.id}"`;

const greatestDivisor = (a: number, b: number): number => (b === 0 ? a : greatestDivisor(b, a % b));

/** The shape a camera keeps in a viewport, in words: the frame's when the viewport has its size, else that of its place. */
function shapeWords(viewport: ViewBox, frame: Frame): string {
  const [width, height] = [Math.round(viewport.width), Math.round(viewport.height)];
  const divisor = greatestDivisor(width, height);
  const rule = `height = width × ${height / divisor}/${width / divisor}`;
  return isSameSize(viewport, outputBox(frame)) ? `the frame's shape (${rule})` : `the shape of the place the animation has (${width} × ${height} here: ${rule})`;
}

/** A camera whose height is not its width × the shape of its viewport (16:9: height = width × 9/16). */
export function cameraShapeFaults(project: Project): string[] {
  return project.story.snapshots.flatMap((snapshot) => {
    const { camera } = snapshot;
    if (camera === undefined || isSpeakerOnly(snapshot)) return [];
    const { viewport } = viewOf(project, snapshot);
    if (Math.abs(camera.height - camera.width * (viewport.height / viewport.width)) <= CAMERA_SHAPE_TOLERANCE) return [];
    return [`${nameOf(snapshot)}: a camera keeps ${shapeWords(viewport, project.frame)}; this one is ${camera.width} × ${camera.height}.`];
  });
}

/** The ids above an element, its parent first. */
function ancestorsOf(byId: ReadonlyMap<string, Element>, id: string): Set<string> {
  const found = new Set<string>();
  for (let parent = byId.get(id)?.parentId; parent != null && !found.has(parent); parent = byId.get(parent)?.parentId) found.add(parent);
  return found;
}

/** A part and its parent (at any depth), or two parts of one panel: their overlap is the panel's design. */
function isFamily(byId: ReadonlyMap<string, Element>, first: string, second: string): boolean {
  const parent = byId.get(first)?.parentId;
  return ancestorsOf(byId, first).has(second) || ancestorsOf(byId, second).has(first) || (parent != null && parent === byId.get(second)?.parentId);
}

const shared = (a: Box, b: Box): number => {
  const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (across <= 0 || down <= 0) return 0;
  return (across * down) / Math.min(a.width * a.height, b.width * b.height);
};

interface Mark {
  id: string;
  isText: boolean;
  box: Box;
}

/** The texts and icons a still shows, with their boxes as seen: a lane's title counts as a text of the lane, measured by `measuring`. */
function marksOf(project: Project, snapshot: Snapshot, measuring: Measuring): Mark[] {
  const { viewport, camera } = viewOf(project, snapshot);
  const scale = viewport.width / camera.width;
  return seenElements(project, snapshot).flatMap(({ element, box }): Mark[] => {
    const { content } = element;
    if (content.kind === 'text') return [{ id: element.id, isText: true, box }];
    if (content.kind === 'icon') return [{ id: element.id, isText: false, box }];
    if (content.kind !== 'lane') return [];
    // A lane draws its title in its top left corner (`TEXT_STYLES.lane`: inset, letter size and line height, in the lane's units).
    const pad = TEXT_STYLES.lane.inset * scale;
    const width = measuring.measurer.lineWidth(content.title, measureStyle('lane', measuring.font, {}, { slack: 1 })) * scale;
    const label = { x: box.x + pad, y: box.y + pad, width, height: TEXT_STYLES.lane.size * TEXT_STYLES.lane.lineHeight * scale };
    return [{ id: element.id, isText: true, box: label }];
  });
}

/**
 * A text that covers more than 20% of the smaller box of another seen text or icon, in any still (key or interim). Two parts of one
 * panel, and a part and its parent, do not count. `measurer`: what measures a lane's title, in the project's font (the estimate by default).
 */
export function textOverlapFaults(project: Project, measurer: TextMeasurer = estimateMeasurer): string[] {
  const byId = new Map(project.story.elements.map((element) => [element.id, element]));
  const measuring = measuringFor(project.theme, measurer);
  return judgedStills(project).flatMap((snapshot) => {
    const marks = marksOf(project, snapshot, measuring);
    return marks.flatMap((first, index) =>
      marks.slice(index + 1).flatMap((second) => {
        if ((!first.isText && !second.isText) || isFamily(byId, first.id, second.id)) return [];
        return shared(first.box, second.box) > TEXT_OVERLAP_SHARE ? [`${nameOf(snapshot)}: texts overlap: "${first.id}" and "${second.id}".`] : [];
      }),
    );
  });
}

/** Below this opacity a text is not seen in a still. */
const UNSEEN_OPACITY = 0.001;

/** Whether a world state shows its element: some opacity and a box. */
const isSeen = (state: ElementState | undefined): state is ElementState => state !== undefined && state.opacity > UNSEEN_OPACITY && state.width > 0 && state.height > 0;

/**
 * Two-line texts (not a body) that need a third line at their world box, in every still, key and interim: one fault per
 * still, listing them in element order. `measurer`: in the project's font (the estimate by default).
 */
export function twoLineFaults(project: Project, measurer: TextMeasurer = estimateMeasurer): string[] {
  const { elements } = project.story;
  const measuring = measuringFor(project.theme, measurer);
  return judgedStills(project).flatMap((snapshot) => {
    const world = resolveWorldStates(elements, snapshot.states);
    const cut = elements.filter(({ id, content, look }) => {
      const state = world[id];
      if (content.kind !== 'text' || content.lines !== 2 || content.style === 'body' || !isSeen(state)) return false;
      return !twoLineFits(measuring, content.text, state.height, textKindOf(content), look?.weight, state.width, content.lineHeight);
    });
    if (cut.length === 0) return [];
    return [`${nameOf(snapshot)}: text cut off after two lines: ${cut.map(({ id }) => `"${id}"`).join(', ')}. Make its box wider, lower its box, or say it in fewer words.`];
  });
}

interface WorldStill {
  snapshot: Snapshot;
  world: Record<string, ElementState>;
}

const NO_PANELS: ReadonlySet<string> = new Set();

/**
 * The advice for a body cut on a panel (TM P8.10, D9; P8.fix B2): on a panel shorter than its cell that does not grow on
 * height, the types that grow for it; on one that cannot grow taller there, a larger cell (a body keeps its letter size, so
 * more room holds more of it); on a panel placed by its own box (`free`, `slots`, a diagram, `states`, a parent panel), a
 * larger box (P8.fix2).
 */
const BODY_IN_PANEL = ` In a panel, the types ${growingTypes('height')} grow to fit it, up to their cell; or give the panel "sizing": { "height": "hug" }.`;
const BODY_IN_FULL_PANEL = ' Its panel cannot grow taller in its place: give it a larger cell (a larger area, fewer panels beside it), or say it in fewer words.';
const BODY_IN_OWN_BOX = ' Its panel is placed by its own box: give it a larger box, or say it in fewer words.';

/** The panel advice of a body on `parentId` resting in `snapshotId`: none off a panel. */
function bodyAdvice(parentId: string | undefined, snapshotId: string, panels: ReadonlySet<string>, room: PanelRooms): string {
  if (parentId === undefined || !panels.has(parentId)) return '';
  const here = room.get(snapshotId);
  if (here?.height.has(parentId) === true) return BODY_IN_PANEL;
  return here?.cell.has(parentId) === true ? BODY_IN_FULL_PANEL : BODY_IN_OWN_BOX;
}

/** The first still (in story order) that shows an element, with its world box there: where the stage rests it. */
function restingBox(stills: readonly WorldStill[], id: string): { snapshot: Snapshot; state: ElementState } | undefined {
  for (const { snapshot, world } of stills) {
    const state = world[id];
    if (isSeen(state)) return { snapshot, state };
  }
  return undefined;
}

/**
 * Bodies whose wrapped lines are more than their resting box holds. The stage draws a body at its resting box and scales
 * it, so its lines are the same in every still: one fault per body, named by the still it rests in. A body may rest in a
 * picture that the speaker fills; it counts when another still shows it.
 */
export function bodyCutFaults(project: Project, measurer: TextMeasurer = estimateMeasurer, panels: ReadonlySet<string> = NO_PANELS, room: PanelRooms = new Map()): string[] {
  const { elements, snapshots } = project.story;
  const bodies = elements.filter(({ content }) => content.kind === 'text' && content.style === 'body');
  if (bodies.length === 0) return [];
  const measuring = measuringFor(project.theme, measurer);
  const stills = snapshots.map((snapshot) => ({ snapshot, world: resolveWorldStates(elements, snapshot.states) }));
  return bodies.flatMap(({ id, content, parentId }) => {
    if (content.kind !== 'text') return [];
    const rest = restingBox(stills, id);
    if (rest === undefined || !stills.some(({ snapshot, world }) => !isSpeakerOnly(snapshot) && isSeen(world[id]))) return [];
    const lines = wrappedBodyLines(measuring, content.text, rest.state.width);
    const fits = bodyLines(rest.state.height, content.lineHeight);
    if (lines <= fits) return [];
    return [`${nameOf(rest.snapshot)}: body text longer than its box, ${fits} of its ${lines} lines fit: "${id}". Give its box more height or width (a body keeps its letter size), or say it in fewer words.${bodyAdvice(parentId, rest.snapshot.id, panels, room)}`];
  });
}

/**
 * The faults of every still: camera shape, texts that overlap (lane titles measured by `measurer`), two-line texts cut,
 * bodies cut. `panels`: the panels of the answer, whose cut bodies get the advice of panels (TM P8.10); `room`: the panels of
 * each picture that could still grow taller in their cell, the only ones offered `hug` (TM P8.fix, B2).
 */
export function stillFaults(project: Project, measurer: TextMeasurer = estimateMeasurer, panels: ReadonlySet<string> = NO_PANELS, room: PanelRooms = new Map()): string[] {
  return [...cameraShapeFaults(project), ...textOverlapFaults(project, measurer), ...twoLineFaults(project, measurer), ...bodyCutFaults(project, measurer, panels, room)];
}
