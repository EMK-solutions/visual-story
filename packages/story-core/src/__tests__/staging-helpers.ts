import { speakerAt, type SpeakerView } from '../staging/speaker';
import { stagingBoxes } from '../staging/boxes';
import type { Staging } from '../staging/types';
import { resolveTimeline, stateAt } from '../timeline';
import { SCHEMA_VERSION, type Camera, type Element, type ElementState, type Frame, type Project, type Snapshot, type Transition, type ViewBox } from '../types';

export const HOLD_SECONDS = 2;
export const MOVE_SECONDS = 1;
/** Samples of a move, both ends included. */
export const SAMPLES = 101;

/** From one sample to the next: the most a side of the viewport or the slot, and of an element, may move, as shares of the output's longer side, and the most an opacity may change. */
const MOST = { viewSide: 0.035, elementSide: 0.1, opacity: 0.08 } as const;
const TOLERANCE = 1e-6;
const VISIBLE = 0.01;
/** A speaker as opaque as this hides what is under him: the last moment of fading in differs from the still by less. */
const COVERING_OPACITY = 0.999;
/** And one whose slot is this near to the edges of the output, in px: the last moment of growing. */
const COVERING_MARGIN = 1;

export interface StagedPicture {
  id: string;
  staging: Staging;
  /** How much closer than the whole viewport the camera is. Omitted: no camera. */
  zoom?: number;
}

type Box = ViewBox;

// ---- Stories ---------------------------------------------------------------------

/** A title of the full width, a header that stands on the view, a dot that stays in another place, one that leaves and one that comes. */
const text = (id: string, extra: Partial<Element> = {}): Element => ({ id, content: { kind: 'text', text: 'Quarterly review', style: 'title' }, ...extra });
const dot = (id: string): Element => ({ id, content: { kind: 'shape', shape: 'circle' } });
const ELEMENTS: Element[] = [text('title'), text('header', { anchor: 'view' }), dot('stays'), dot('odd'), dot('even')];

export const HEADER = { y: 170, height: 110 } as const;

/** The boxes of a picture in the pixels of its viewport. */
function seenStates({ width, height }: Box, index: number): Record<string, Box & { opacity: number }> {
  const isEven = index % 2 === 0;
  return {
    title: { x: 80, y: 40, width: width - 160, height: 110, opacity: 1 },
    header: { x: 80, y: HEADER.y, width: width - 160, height: HEADER.height, opacity: 1 },
    stays: { x: isEven ? 100 : width - 340, y: isEven ? 400 : height - 340, width: isEven ? 200 : 240, height: isEven ? 200 : 240, opacity: 1 },
    odd: { x: width / 2 - 100, y: 420, width: 200, height: 200, opacity: isEven ? 0 : 1 },
    even: { x: width / 2 - 100, y: 420, width: 200, height: 200, opacity: isEven ? 1 : 0 },
  };
}

/** A picture whose elements are placed so that its camera shows them at those boxes. One that the speaker fills shows none. */
function snapshotOf({ id, staging, zoom }: StagedPicture, index: number, frame: Frame): Snapshot {
  const { viewport } = stagingBoxes(staging, frame);
  if (viewport === null) return { id, title: id, staging, states: {} };
  const scale = zoom ?? 1;
  const camera: Camera = { x: zoom === undefined ? 0 : 60 + 40 * index, y: zoom === undefined ? 0 : 30, width: viewport.width / scale, height: viewport.height / scale };
  const states = Object.fromEntries(
    Object.entries(seenStates(viewport, index)).map(([name, { x, y, width, height, opacity }]): [string, ElementState] => [
      name,
      { x: camera.x + x / scale, y: camera.y + y / scale, width: width / scale, height: height / scale, opacity },
    ]),
  );
  return { id, title: id, staging, states, ...(zoom === undefined ? {} : { camera }) };
}

/** A story of the pictures, `scenes`: ids of the pictures in playing order, one list per scene. Every move lasts 1 s unless `move` says more. */
export function stagedStory(pictures: readonly StagedPicture[], frame: Frame, scenes: readonly string[][] = [pictures.map(({ id }) => id)], move: Partial<Transition> = {}): Project {
  const order = scenes.flat();
  const pairs = [...new Set(order.slice(1).flatMap((id, index) => (id === order[index] ? [] : [`${order[index]}>${id}`])))];
  return {
    schemaVersion: SCHEMA_VERSION,
    frame,
    speech: { segments: order.map((_, index) => ({ id: `s${index}`, text: 'Words.', durationSeconds: HOLD_SECONDS })) },
    story: {
      id: 'staged',
      elements: ELEMENTS,
      snapshots: pictures.map((picture, index) => snapshotOf(picture, index, frame)),
      transitions: pairs.map((id): Transition => {
        const [fromSnapshotId, toSnapshotId] = id.split('>');
        return { id, fromSnapshotId, toSnapshotId, durationSeconds: MOVE_SECONDS, ease: 'settle', ...move };
      }),
      sceneIds: scenes.map((_, index) => `scene-${index}`),
      scenes: Object.fromEntries(
        scenes.map((ids, scene) => {
          const before = scenes.slice(0, scene).flat().length;
          return [`scene-${scene}`, { id: `scene-${scene}`, beats: ids.map((snapshotId, beat) => ({ id: `b${before + beat}`, snapshotId, speechSegmentId: `s${before + beat}` })) }];
        }),
      ),
    },
  };
}

// ---- What is seen ----------------------------------------------------------------

/** The output at one time. */
export interface Look {
  seconds: number;
  viewport: Box;
  camera: Camera;
  /** The elements that show, in output pixels. */
  boxes: ReadonlyMap<string, Box & { opacity: number }>;
  speaker: SpeakerView | null;
}

export function lookAt(project: Project, seconds: number): Look {
  const { viewport, camera, elements } = stateAt(project, seconds);
  const scale = viewport.width / camera.width;
  const boxes = elements.map(({ elementId, x, y, width, height, opacity }): [string, Box & { opacity: number }] => [
    elementId,
    { x: viewport.x + (x - camera.x) * scale, y: viewport.y + (y - camera.y) * scale, width: width * scale, height: height * scale, opacity },
  ]);
  return { seconds, viewport, camera, boxes: new Map(boxes.filter(([, { opacity }]) => opacity > VISIBLE)), speaker: speakerAt(project, seconds) };
}

/** Every move at `SAMPLES` moments, in story order. The last moment of one is the first of its hold. */
export const moveLooks = (project: Project): Look[][] =>
  resolveTimeline(project)
    .segments.filter(({ kind }) => kind === 'transition')
    .map(({ startSeconds, durationSeconds }) => Array.from({ length: SAMPLES }, (_, index) => lookAt(project, startSeconds + (durationSeconds * index) / (SAMPLES - 1))));

// ---- Faults: a line per rule broken, so that a failing test names the moment ---------

const SIDES = ['x', 'y', 'width', 'height'] as const;
const EDGES = [({ x }: Box) => x, ({ y }: Box) => y, ({ x, width }: Box) => x + width, ({ y, height }: Box) => y + height] as const;
const longerSide = ({ designWidth, designHeight }: Frame): number => Math.max(designWidth, designHeight);
/** The furthest that a side of the box moved. */
const sideShift = (a: Box, b: Box): number => Math.max(...EDGES.map((edge) => Math.abs(edge(a) - edge(b))));
const isSameBox = (a: Box, b: Box): boolean => SIDES.every((side) => Math.abs(a[side] - b[side]) <= TOLERANCE);
const at = ({ seconds }: Look): string => `at ${seconds.toFixed(2)} s`;

const isWhole = (box: Box, { designWidth, designHeight }: Frame): boolean => sideShift(box, { x: 0, y: 0, width: designWidth, height: designHeight }) <= COVERING_MARGIN;
/** The speaker covers everything, so nothing under him is seen to jump. */
export const isCovered = ({ speaker }: Look, frame: Frame): boolean => speaker !== null && speaker.opacity >= COVERING_OPACITY && isWhole(speaker.slot, frame);

/** The speaker is not there, has faded out, or stands outside the output. */
function isHidden(speaker: SpeakerView | null, { designWidth, designHeight }: Frame): boolean {
  if (speaker === null || speaker.opacity <= TOLERANCE) return true;
  const { x, y, width, height } = speaker.slot;
  return x + width <= TOLERANCE || y + height <= TOLERANCE || x >= designWidth - TOLERANCE || y >= designHeight - TOLERANCE;
}

/** What shows of a speaker who comes or goes in the next moment may be as little as a jump: a thin strip at the edge, or a faint picture. */
function isHardlyThere(speaker: SpeakerView | null, frame: Frame): boolean {
  if (speaker === null || speaker.opacity <= MOST.opacity) return true;
  const { x, y, width, height } = speaker.slot;
  const inside = Math.min(x + width, y + height, frame.designWidth - x, frame.designHeight - y);
  return inside <= MOST.viewSide * longerSide(frame);
}

/** What jumps between two moments that follow each other. */
function jumpsBetween(was: Look, is: Look, frame: Frame): string[] {
  const faults: string[] = [];
  const [ofView, ofElement] = [MOST.viewSide * longerSide(frame), MOST.elementSide * longerSide(frame)];
  if (!isCovered(was, frame) || !isCovered(is, frame)) {
    if (sideShift(was.viewport, is.viewport) > ofView) faults.push(`the viewport jumps ${at(is)}`);
    for (const id of new Set([...was.boxes.keys(), ...is.boxes.keys()])) {
      const [a, b] = [was.boxes.get(id), is.boxes.get(id)];
      if (a && b && sideShift(a, b) > ofElement) faults.push(`${id} jumps ${at(is)}`);
      if (Math.abs((a?.opacity ?? 0) - (b?.opacity ?? 0)) > MOST.opacity) faults.push(`${id} pops ${at(is)}`);
    }
  }
  const [before, after] = [was.speaker, is.speaker];
  if (before && after) {
    if (sideShift(before.slot, after.slot) > ofView) faults.push(`the slot jumps ${at(is)}`);
    if (Math.abs(before.opacity - after.opacity) > MOST.opacity) faults.push(`the speaker pops ${at(is)}`);
  } else if (!isHardlyThere(before, frame) || !isHardlyThere(after, frame)) faults.push(`the speaker comes or goes at once ${at(is)}`);
  return faults;
}

export const jumpFaults = (looks: readonly Look[], frame: Frame): string[] => looks.slice(1).flatMap((look, index) => jumpsBetween(looks[index], look, frame));

/** A move starts and ends as the still beside it. Under a speaker who covers everything the picture may differ. */
export function endFaults(end: Look, still: Look, frame: Frame): string[] {
  const faults: string[] = [];
  const isSpeakerSame = end.speaker && still.speaker ? isSameBox(end.speaker.slot, still.speaker.slot) && Math.abs(end.speaker.opacity - still.speaker.opacity) <= TOLERANCE : isHidden(end.speaker, frame) && isHidden(still.speaker, frame);
  if (!isSpeakerSame) faults.push(`the speaker is not as at rest ${at(end)}`);
  if (isCovered(end, frame) && isCovered(still, frame)) return faults;
  if (!isSameBox(end.viewport, still.viewport) || !isSameBox(end.camera, still.camera)) faults.push(`the view is not as at rest ${at(end)}`);
  const ids = new Set([...end.boxes.keys(), ...still.boxes.keys()]);
  for (const id of ids) {
    const [a, b] = [end.boxes.get(id), still.boxes.get(id)];
    if (!a || !b || !isSameBox(a, b) || Math.abs(a.opacity - b.opacity) > TOLERANCE) faults.push(`${id} is not as at rest ${at(end)}`);
  }
  return faults;
}

/** The camera has the shape of its viewport, and the scale goes one way. */
export function shapeFaults(looks: readonly Look[]): string[] {
  const scales = looks.map(({ viewport, camera }) => viewport.width / camera.width);
  const way = Math.sign(scales[scales.length - 1] - scales[0]);
  const stretched = looks.filter(({ viewport, camera }) => Math.abs(camera.height / camera.width - viewport.height / viewport.width) > TOLERANCE);
  const turned = looks.slice(1).filter((_, index) => (scales[index + 1] - scales[index]) * (way || 1) < -TOLERANCE || (way === 0 && Math.abs(scales[index + 1] - scales[index]) > TOLERANCE));
  return [...stretched.map((look) => `the camera has another shape than the viewport ${at(look)}`), ...turned.map((look) => `the scale turns back ${at(look)}`)];
}

/** Whether two intervals together reach from 0 to `length`. */
const spans = (a: readonly [number, number], b: readonly [number, number], length: number): boolean => {
  const [first, second] = a[0] <= b[0] ? [a, b] : [b, a];
  return first[0] <= TOLERANCE && second[0] <= first[1] + TOLERANCE && Math.max(first[1], second[1]) >= length - TOLERANCE;
};

/** The output shows nothing but the animation and the speaker: no stage colour beside them. */
export function gapFaults(looks: readonly Look[], { designWidth, designHeight }: Frame): string[] {
  const across = ({ x, width }: Box): [number, number] => [x, x + width];
  const down = ({ y, height }: Box): [number, number] => [y, y + height];
  const isFilled = ({ viewport, speaker }: Look): boolean => {
    const slot = speaker?.slot ?? viewport;
    const isRow = [viewport, slot].every((box) => spans(down(box), down(box), designHeight));
    const isColumn = [viewport, slot].every((box) => spans(across(box), across(box), designWidth));
    return (isRow && spans(across(viewport), across(slot), designWidth)) || (isColumn && spans(down(viewport), down(slot), designHeight));
  };
  return looks.filter((look) => !isFilled(look)).map((look) => `the stage colour shows ${at(look)}`);
}

/** The full-width title stays inside the viewport. */
export const titleFaults = (looks: readonly Look[]): string[] =>
  looks.flatMap((look) => {
    const title = look.boxes.get('title');
    if (!title) return [];
    const isInside = title.x >= look.viewport.x - TOLERANCE && title.x + title.width <= look.viewport.x + look.viewport.width + TOLERANCE;
    return isInside ? [] : [`the title reaches over the edge ${at(look)}`];
  });

/** The header on the view keeps its height and its place under the top of the viewport. */
export const headerFaults = (looks: readonly Look[]): string[] =>
  looks.flatMap((look) => {
    const header = look.boxes.get('header');
    if (!header) return [];
    const isKept = Math.abs(header.height - HEADER.height) <= TOLERANCE && Math.abs(header.y - look.viewport.y - HEADER.y) <= TOLERANCE;
    return isKept ? [] : [`the header leaves its place ${at(look)}`];
  });

/** `back` is `there` in the opposite order: viewport, camera and speaker. For moves of an even ease. */
export function backwardFaults(there: readonly Look[], back: readonly Look[], frame: Frame): string[] {
  return there.flatMap((look, index) => {
    const mirror = back[back.length - 1 - index];
    const isSpeakerSame = look.speaker && mirror.speaker ? isSameBox(look.speaker.slot, mirror.speaker.slot) && Math.abs(look.speaker.opacity - mirror.speaker.opacity) <= TOLERANCE : isHidden(look.speaker, frame) && isHidden(mirror.speaker, frame);
    const isSame = isSpeakerSame && isSameBox(look.viewport, mirror.viewport) && isSameBox(look.camera, mirror.camera);
    return isSame ? [] : [`the way back differs ${at(look)}`];
  });
}
