import { expect } from 'vitest';
import zoomDemo from '../../../../../apps/story/scripts/uc-map-003.script.json';
import cornerDemo from '../../../../../apps/story/scripts/uc-map-004.script.json';
import nextDemo from '../../../../../apps/story/scripts/uc-map-005.script.json';
import worldDemo from '../../../../../apps/story/scripts/uc-map-006.script.json';
import cantonsDemo from '../../../../../apps/story/scripts/uc-map-007.script.json';
import valueDemo from '../../../../../apps/story/scripts/uc-map-011.script.json';
import lightUpDemo from '../../../../../apps/story/scripts/uc-map-001.script.json';
import focusDemo from '../../../../../apps/story/scripts/uc-map-002.script.json';
import officesDemo from '../../../../../apps/story/scripts/uc-map-012.script.json';
import { compileScript, getDataSet, getRegion, parseScript, projectDuration, resolveTimeline, stateAt } from '../../index';
import type { Element, ElementFrameState, FrameState, Project, TransitionSegment } from '../../types';
import type { Box } from '../../verbs/arrange';
import type { VerbStep } from '../../verbs/script';

/** The demo script of each map case, as the player shows it. `common.test.ts` checks that none is missing. */
export const DEMO_SCRIPTS = { 'uc-map-006': worldDemo, 'uc-map-011': valueDemo, 'uc-map-001': lightUpDemo, 'uc-map-002': focusDemo, 'uc-map-012': officesDemo, 'uc-map-003': zoomDemo, 'uc-map-004': cornerDemo, 'uc-map-005': nextDemo, 'uc-map-007': cantonsDemo } as const;
export type DemoId = keyof typeof DEMO_SCRIPTS;
export const DEMO_IDS = Object.keys(DEMO_SCRIPTS) as DemoId[];

export const demo = (id: DemoId): Project => compileScript(DEMO_SCRIPTS[id]);

/** The steps of a demo, in order. */
export const stepsOf = (id: DemoId): VerbStep[] => parseScript(DEMO_SCRIPTS[id]).scenes.flatMap(({ steps }) => steps);

/** The demo with other steps after the same start: for the criteria that begin with "Variant". */
export const variantOf = (id: DemoId, steps: readonly VerbStep[]): Project => compileScript({ ...DEMO_SCRIPTS[id], scenes: [{ title: 'Variant', steps }] });

/** The criteria measure in px of a frame this wide. */
const FRAME_WIDTH = 1920;
export const WHOLE_FRAME: Box = { x: 0, y: 0, width: FRAME_WIDTH, height: 1080 };
export const isInside = (inner: Box, outer: Box): boolean =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

/** One look per frame of a video. */
export const FRAME_SECONDS = 1 / 60;

/** Every moment from `from` to `to`, a frame apart, with both ends. */
export function moments(from: number, to: number): number[] {
  const count = Math.max(1, Math.round((to - from) / FRAME_SECONDS));
  return Array.from({ length: count + 1 }, (_, index) => from + ((to - from) * index) / count);
}

export const wholeStory = (project: Project): number[] => moments(0, projectDuration(project));

/** The end of the sentence whose words contain `words`: "after the line" in the criteria. */
export function endOfLine(project: Project, words: string): number {
  const spoken = project.speech.segments.filter(({ text }) => text.includes(words));
  expect(spoken, `one line with "${words}"`).toHaveLength(1);
  const hold = resolveTimeline(project).segments.find((segment) => segment.kind === 'hold' && segment.speechSegmentId === spoken[0]!.id);
  if (!hold) throw new Error(`"${words}" is not spoken`);
  return hold.startSeconds + hold.durationSeconds;
}

export const stillAfter = (project: Project, words: string): FrameState => stateAt(project, endOfLine(project, words));

/**
 * "At every moment" of a move: 60 equal parts of the way from the end of the sentence before into the picture of a line, with both
 * ends. A short silent picture in between is part of it.
 */
export function wayInto(project: Project, words: string): Array<{ seconds: number; frame: FrameState }> {
  const lines = project.speech.segments.filter(({ text }) => text !== '');
  const index = lines.findIndex(({ text }) => text.includes(words));
  const hold = resolveTimeline(project).segments.find((segment) => segment.kind === 'hold' && segment.speechSegmentId === lines[index]?.id);
  const before = lines[index - 1];
  if (!hold || !before) throw new Error(`no move into "${words}"`);
  const from = endOfLine(project, before.text);
  return Array.from({ length: 61 }, (_, part) => from + ((hold.startSeconds - from) * part) / 60).map((seconds) => ({ seconds, frame: stateAt(project, seconds) }));
}

/** The picture at the end of every line, in order. */
export const allStills = (project: Project): FrameState[] => project.speech.segments.filter(({ text }) => text !== '').map(({ text }) => stillAfter(project, text));

/** The moves between the stills, in order. */
export const movesOf = (project: Project): TransitionSegment[] => resolveTimeline(project).segments.filter((segment) => segment.kind === 'transition');

export function stateOf(frame: FrameState, id: string): ElementFrameState {
  const found = frame.elements.find(({ elementId }) => elementId === id);
  if (!found) throw new Error(`"${id}" is not in the picture`);
  return found;
}

/** Opacity and highlight of an element, 0 when it is not in the picture or has none. */
const amount = (frame: FrameState, id: string, value: 'opacity' | 'highlight'): number => {
  const found = frame.elements.find(({ elementId }) => elementId === id);
  return found && (value === 'highlight' || found.visible) ? (found[value] ?? 0) : 0;
};
export const opacityOf = (frame: FrameState, id: string): number => amount(frame, id, 'opacity');
export const highlightOf = (frame: FrameState, id: string): number => amount(frame, id, 'highlight');

/** "Starts" in the criteria: the first moment at which the value is above 0. */
export function startOf(project: Project, id: string, value: 'opacity' | 'highlight'): number {
  const found = wholeStory(project).find((seconds) => amount(stateAt(project, seconds), id, value) > 0);
  if (found === undefined) throw new Error(`"${id}" never starts`);
  return found;
}

/** A country of the demo, by its code: `europe-de` with its labels. */
export const country = (code: string): { id: string; name: string; figure: string } => {
  const id = `europe-${code.toLowerCase()}`;
  return { id, name: `${id}-name`, figure: `${id}-figure` };
};

export const regionsOf = (project: Project): Array<{ id: string; code: string; element: Element }> =>
  project.story.elements.flatMap((element) => (element.content.kind === 'region' ? [{ id: element.id, code: element.content.region.split('/')[1]!, element }] : []));

const TOLERANCE = 0.01;
export const isLit = (frame: FrameState, id: string): boolean => Math.abs(highlightOf(frame, id) - 1) <= TOLERANCE;
export const isQuiet = (frame: FrameState, id: string): boolean => highlightOf(frame, id) <= TOLERANCE;
export const isFullStrength = (frame: FrameState, id: string): boolean => highlightOf(frame, id) >= 0.99 && opacityOf(frame, id) === 1;

const codesWhere = (project: Project, holds: (id: string) => boolean): string[] => regionsOf(project).filter(({ id }) => holds(id)).map(({ code }) => code).sort();
export const litCodes = (project: Project, frame: FrameState): string[] => codesWhere(project, (id) => isLit(frame, id));
export const quietCodes = (project: Project, frame: FrameState): string[] => codesWhere(project, (id) => isQuiet(frame, id));
/** Codes of the countries whose name, or figure, shows at all. */
export const shownCodes = (project: Project, frame: FrameState, label: 'name' | 'figure'): string[] => codesWhere(project, (id) => opacityOf(frame, `${id}-${label}`) > 0);

export function textOf(project: Project, id: string): string {
  const content = project.story.elements.find((element) => element.id === id)?.content;
  if (content?.kind !== 'text') throw new Error(`"${id}" is not a text`);
  return content.text;
}

/**
 * "Label on its country" in the criteria: the middle of the label is inside the country's box.
 * For a name set to sit below its country: directly under it, centred.
 */
export function isOnCountry(project: Project, frame: FrameState, id: string): boolean {
  const content = project.story.elements.find((element) => element.id === id)?.content;
  if (content?.kind !== 'region') throw new Error(`"${id}" is not a region`);
  const [box, label] = [stateOf(frame, id), stateOf(frame, `${id}-name`)];
  const middle = { x: label.x + label.width / 2, y: label.y + label.height / 2 };
  if (getRegion(content.region)?.labelSide === 'below') {
    const gap = label.y - (box.y + box.height);
    return Math.abs(middle.x - (box.x + box.width / 2)) < 1 && gap >= 0 && gap < label.height / 2;
  }
  return middle.x >= box.x && middle.x <= box.x + box.width && middle.y >= box.y && middle.y <= box.y + box.height;
}

/** The number that a `stat` shows at this moment. */
export function shownNumber(frame: FrameState, id: string): number {
  const { value, counted } = stateOf(frame, id);
  if (value === undefined) throw new Error(`"${id}" shows no number`);
  return value * (counted ?? 1);
}

/** The camera, and for every element that shows what the criteria compare: box, `highlight`, `dim`, `opacity` and number. */
export const looksOf = (frame: FrameState) => ({
  camera: frame.camera,
  elements: Object.fromEntries(
    frame.elements
      .filter(({ visible, opacity }) => visible && opacity > 0)
      .map((each) => [each.elementId, { box: boxOf(each), highlight: each.highlight ?? 0, dim: each.dim ?? 0, opacity: each.opacity, number: each.value === undefined ? undefined : shownNumber(frame, each.elementId) }]),
  ),
});

export const boxOf = ({ x, y, width, height }: ElementFrameState): number[] => [x, y, width, height];

/** Camera and boxes of the map, and of its countries unless only the map is asked for. */
export const placesOf = (project: Project, frame: FrameState, parts: 'map' | 'map and countries'): unknown => ({
  camera: frame.camera,
  boxes: ['europe', ...(parts === 'map' ? [] : regionsOf(project).map(({ id }) => id))].map((id) => boxOf(stateOf(frame, id))),
});

/** Where an element is on the frame, in px of a 1920 frame. */
export function onFrame(frame: FrameState, id: string): Box {
  const { x, y, width, height } = stateOf(frame, id);
  const { camera } = frame;
  const scale = FRAME_WIDTH / camera.width;
  return { x: (x - camera.x) * scale, y: (y - camera.y) * scale, width: width * scale, height: height * scale };
}

/** "Share of the view" in the criteria: the larger of the shares in width and in height. */
export function shareOfView({ camera, elements }: FrameState, id: string): number {
  const box = elements.find(({ elementId }) => elementId === id);
  if (!box) throw new Error(`"${id}" is not in the picture`);
  return Math.max(box.width / camera.width, box.height / camera.height);
}

/** The offices of the data set, in its order, with the ids they have in the demo. */
export interface Office {
  id: string;
  city: string;
  code: string;
  lon: number;
  lat: number;
  headcount: number;
}
export const officesOf = (): Office[] =>
  rowsOf('offices').map(({ city, code, longitude, latitude, headcount }) => ({
    id: `europe-${String(city).toLowerCase().replaceAll(' ', '-')}`,
    city: String(city),
    code: String(code),
    lon: Number(longitude),
    lat: Number(latitude),
    headcount: Number(headcount),
  }));

/** The rows of a data set, by country code. */
export function rowsOf(dataSet: string): Array<Record<string, string | number | null>> {
  const found = getDataSet(dataSet);
  if (!found) throw new Error(`No data set "${dataSet}"`);
  return found.rows;
}

export function valueOf(dataSet: string, code: string, column: string): string | number | null {
  const row = rowsOf(dataSet).find((each) => each.code === code);
  if (!row || row[column] === undefined) throw new Error(`No "${column}" of "${code}" in "${dataSet}"`);
  return row[column];
}
